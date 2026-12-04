import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { requireNexaPermission } from '../middleware/nexaPermission.js';
import { asyncHandler, HttpError, notFound } from '../utils/http.js';
import { storage } from '../utils/storage.js';
import { extractKnowledgeText, KNOWLEDGE_EXTENSIONS, KNOWLEDGE_MAX_BYTES } from '../services/nexa/contentExtraction.js';
import { getKnowledgeSettings, publicSettings, updateKnowledgeSettings, indexKnowledgeDocument } from '../services/nexa/knowledgeService.js';

export const nexaKnowledgeRouter = express.Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: KNOWLEDGE_MAX_BYTES, files: 1 } });
const params = z.object({ id: z.string().uuid() });

// Proyeksi aman untuk semua respons: fileKey, sourceUrl, dan extractedPreview
// TIDAK pernah diteruskan; preview khusus disajikan lewat endpoint :id/preview.
const publicDoc = (row) => ({
  id: row.id,
  title: row.title,
  sourceType: row.sourceType,
  fileName: row.fileName,
  mimeType: row.mimeType,
  fileSize: row.fileSize?.toString() ?? null,
  status: row.status,
  statusMessage: row.statusMessage,
  enabled: row.enabled,
  pageCount: row.pageCount,
  wordCount: row.wordCount,
  chunkCount: row.chunkCount,
  embeddingProvider: row.embeddingProvider,
  embeddingModel: row.embeddingModel,
  lastIndexedAt: row.lastIndexedAt,
  approvedAt: row.approvedAt,
  archivedAt: row.archivedAt,
  uploadedById: row.uploadedBy,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

function storeAudit(actorUserId, action, targetId, detail) {
  return prisma.nexaAuditLog.create({ data: { actorUserId, action, targetType: 'nexa_knowledge_document', targetId, detail: detail ?? undefined } }).catch(() => {});
}

nexaKnowledgeRouter.use(requireAuth, requireAdmin);

// Daftar dokumen tidak menyertakan isi teks.
nexaKnowledgeRouter.get('/', requireNexaPermission('nexa.knowledge.read'), asyncHandler(async (_req, res) => {
  const rows = await prisma.nexaKnowledgeDocument.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
  res.json({ data: rows.map(publicDoc) });
}));

// Preview teks hasil ekstraksi untuk review admin sebelum indexing.
nexaKnowledgeRouter.get('/:id/preview', requireNexaPermission('nexa.knowledge.read'), asyncHandler(async (req, res) => {
  const { id } = params.parse(req.params);
  const row = await prisma.nexaKnowledgeDocument.findUnique({ where: { id }, select: { id: true, title: true, status: true, extractedPreview: true, wordCount: true } });
  if (!row) throw notFound('Dokumen tidak ditemukan.');
  res.json({ data: { id: row.id, title: row.title, status: row.status, wordCount: row.wordCount, preview: row.extractedPreview } });
}));

// Upload: ekstraksi dilakukan saat itu juga, hasilnya ditandai ready_for_review.
// Tidak pernah otomatis di-index sebelum admin menyetujui.
nexaKnowledgeRouter.post('/', requireNexaPermission('nexa.knowledge.manage'), upload.single('file'), asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw new HttpError(400, 'File wajib diunggah.', 'file_required');
  const ext = path.extname(file.originalname).toLowerCase();
  if (!KNOWLEDGE_EXTENSIONS.has(ext)) throw new HttpError(400, 'Format file tidak didukung.', 'unsupported_file');
  let extracted;
  try { extracted = await extractKnowledgeText({ fileName: file.originalname, buffer: file.buffer }); } catch (error) { throw new HttpError(400, error.message, 'extraction_failed'); }
  const id = crypto.randomUUID();
  const key = `${id}${ext}`;
  await storage.putPrivate('nexa-knowledge', key, file.buffer);
  try {
    const row = await prisma.nexaKnowledgeDocument.create({
      data: {
        id,
        title: file.originalname,
        sourceType: 'upload',
        fileName: file.originalname,
        mimeType: file.mimetype,
        fileSize: file.size,
        fileKey: key,
        status: 'ready_for_review',
        statusMessage: 'Ekstraksi selesai. Tinjau teks sebelum mengaktifkan indexing.',
        enabled: false,
        wordCount: extracted.wordCount,
        pageCount: extracted.pageCount,
        chunkCount: chunkEstimate(extracted.text),
        extractedPreview: extracted.text.slice(0, 50000),
        uploadedBy: req.user.id,
      },
    });
    await storeAudit(req.user.id, 'nexa_knowledge_uploaded', id, { title: file.originalname, size: file.size });
    res.status(201).json({ data: publicDoc(row), message: 'Dokumen diunggah dan menunggu review.' });
  } catch (error) {
    await storage.deletePrivate('nexa-knowledge', key).catch(() => {});
    throw error;
  }
}));

function chunkEstimate(text) {
  return Math.max(1, Math.ceil(String(text).length / 900));
}

// Menyetujui dan menjalankan indexing (chunk + embedding) dengan konfigurasi
// fitur `embedding` saat itu juga. Status akhir indexed/failed ditulis di
// dalam service.
nexaKnowledgeRouter.post('/:id/index', requireNexaPermission('nexa.knowledge.manage'), asyncHandler(async (req, res) => {
  const { id } = params.parse(req.params);
  const row = await indexKnowledgeDocument(id);
  await storeAudit(req.user.id, 'nexa_knowledge_indexed', id, { chunks: row.chunkCount, model: row.embeddingModel });
  res.json({ data: publicDoc(row) });
}));

// Arsip: menonaktifkan dokumen tanpa menghapus data; chunks tetap tersimpan
// tetapi dikeluarkan dari retrieval (filter enabled+indexed).
nexaKnowledgeRouter.patch('/:id/archive', requireNexaPermission('nexa.knowledge.manage'), asyncHandler(async (req, res) => {
  const { id } = params.parse(req.params);
  const updated = await prisma.nexaKnowledgeDocument.updateMany({ where: { id }, data: { status: 'archived', enabled: false, statusMessage: 'Diarsipkan.', archivedAt: new Date() } });
  if (!updated.count) throw notFound('Dokumen tidak ditemukan.');
  const row = await prisma.nexaKnowledgeDocument.findUnique({ where: { id } });
  await storeAudit(req.user.id, 'nexa_knowledge_archived', id);
  res.json({ data: publicDoc(row) });
}));

// Hapus permanen beserta chunk dan file privat.
nexaKnowledgeRouter.delete('/:id', requireNexaPermission('nexa.knowledge.delete'), asyncHandler(async (req, res) => {
  const { id } = params.parse(req.params);
  const row = await prisma.nexaKnowledgeDocument.findUnique({ where: { id }, select: { fileKey: true } });
  if (!row) throw notFound('Dokumen tidak ditemukan.');
  await prisma.nexaKnowledgeDocument.deleteMany({ where: { id } });
  if (row.fileKey) await storage.deletePrivate('nexa-knowledge', row.fileKey).catch(() => {});
  await storeAudit(req.user.id, 'nexa_knowledge_deleted', id);
  res.json({ data: { id, deleted: true } });
}));

// Pengaturan RAG + chunking. GET dan PATCH.
nexaKnowledgeRouter.get('/settings', requireNexaPermission('nexa.knowledge.read'), asyncHandler(async (_req, res) => {
  res.json({ data: publicSettings(await getKnowledgeSettings()) });
}));

nexaKnowledgeRouter.patch('/settings', requireNexaPermission('nexa.knowledge.manage'), asyncHandler(async (req, res) => {
  const body = z.object({
    // Rentang nilai dikunci di service (clamp) agar form admin tetap ramah:
    // input di luar batas tidak ditolak keras tetapi dibatasi ke nilai aman.
    ragEnabled: z.boolean().optional(),
    embeddingProvider: z.string().trim().max(40).optional(),
    embeddingModel: z.string().trim().max(180).optional(),
    retrievalTopK: z.coerce.number().optional(),
    similarityThreshold: z.coerce.number().optional(),
    maxContextChars: z.coerce.number().optional(),
    chunkSize: z.coerce.number().optional(),
    chunkOverlap: z.coerce.number().optional(),
  }).parse(req.body ?? {});
  const row = await updateKnowledgeSettings(body);
  await storeAudit(req.user.id, 'nexa_knowledge_settings_updated', null, body);
  res.json({ data: publicSettings(row) });
}));
