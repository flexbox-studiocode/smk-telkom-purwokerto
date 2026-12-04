import { createHash } from 'node:crypto';
import { prisma } from '../../db.js';
import { HttpError, notFound } from '../../utils/http.js';
import { storage } from '../../utils/storage.js';
import { extractKnowledgeText } from './contentExtraction.js';
import { chunkKnowledgeText } from './chunking.js';
import { embedTexts } from './embeddingProvider.js';
import { replaceDocumentChunks } from './vectorStore.js';

// Pengaturan Knowledge Base tersimpan pada satu baris nexa_ai_settings.
export async function getKnowledgeSettings() {
  let row = await prisma.nexaAiSetting.findUnique({ where: { id: true } });
  if (!row) {
    row = await prisma.nexaAiSetting.create({ data: {} }).catch(async () => prisma.nexaAiSetting.findUnique({ where: { id: true } }));
  }
  return row;
}

const SETTINGS_FIELDS = ['ragEnabled', 'embeddingProvider', 'embeddingModel', 'retrievalTopK', 'similarityThreshold', 'maxContextChars', 'chunkSize', 'chunkOverlap'];

function clampSettings(input) {
  const out = {};
  if ('ragEnabled' in input) out.ragEnabled = Boolean(input.ragEnabled);
  if ('embeddingProvider' in input) out.embeddingProvider = String(input.embeddingProvider || '').trim() || null;
  if ('embeddingModel' in input) out.embeddingModel = String(input.embeddingModel || '').trim() || null;
  if ('retrievalTopK' in input) out.retrievalTopK = Math.min(20, Math.max(1, Math.round(Number(input.retrievalTopK) || 5)));
  if ('similarityThreshold' in input) out.similarityThreshold = Math.min(1, Math.max(0, Number(input.similarityThreshold) || 0));
  if ('maxContextChars' in input) out.maxContextChars = Math.min(30000, Math.max(200, Math.round(Number(input.maxContextChars) || 6000)));
  if ('chunkSize' in input) out.chunkSize = Math.min(5000, Math.max(100, Math.round(Number(input.chunkSize) || 800)));
  if ('chunkOverlap' in input) out.chunkOverlap = Math.min(2000, Math.max(0, Math.round(Number(input.chunkOverlap) || 100)));
  return out;
}

export async function updateKnowledgeSettings(input) {
  const data = clampSettings(input || {});
  if (!Object.keys(data).length) return getKnowledgeSettings();
  await getKnowledgeSettings();
  return prisma.nexaAiSetting.upsert({
    where: { id: true },
    create: { id: true, ...data },
    update: data,
  });
}

export function publicSettings(row) {
  if (!row) return null;
  const out = {};
  for (const field of SETTINGS_FIELDS) out[field] = row[field];
  out.updatedAt = row.updatedAt;
  return out;
}

function failureMessage(error) {
  return error?.code ? `Indexing gagal: ${error.code}` : `Indexing gagal: ${String(error?.message || error).slice(0, 300)}`;
}

/**
 * Menjalankan ulang indexing untuk satu dokumen: baca file privat, ekstraksi,
 * chunking, embedding via fitur `embedding`, simpan chunk atomik. Status
 * `indexed` hanya ditulis bila seluruh chunk tersimpan; kegagalan apa pun
 * menghasilkan status `failed` dengan pesan aman untuk admin.
 */
export async function indexKnowledgeDocument(documentId) {
  const doc = await prisma.nexaKnowledgeDocument.findUnique({ where: { id: documentId } });
  if (!doc) throw notFound('Dokumen tidak ditemukan.');
  if (!doc.fileKey) throw new HttpError(400, 'Dokumen tidak memiliki file sumber.', 'no_source_file');

  await prisma.nexaKnowledgeDocument.update({ where: { id: documentId }, data: { status: 'processing', statusMessage: 'Memproses dokumen...' } });

  try {
    const buffer = await storage.getPrivate('nexa-knowledge', doc.fileKey);
    const extracted = await extractKnowledgeText({ fileName: doc.fileName || doc.title, buffer });
    const settings = await getKnowledgeSettings();
    const chunks = chunkKnowledgeText(extracted.text, { size: settings.chunkSize, overlap: settings.chunkOverlap });
    if (!chunks.length) throw new HttpError(400, 'Dokumen tidak menghasilkan potongan teks.', 'empty_document');

    const { vectors, provider, model } = await embedTexts(chunks.map((chunk) => chunk.content));
    if (vectors.length !== chunks.length) throw new HttpError(502, 'Jumlah embedding tidak sesuai jumlah potongan.', 'embedding_mismatch');

    const withEmbeddings = chunks.map((chunk, index) => ({
      ...chunk,
      embedding: vectors[index],
      embeddingProvider: provider,
      embeddingModel: model,
    }));
    await replaceDocumentChunks(documentId, withEmbeddings);
    const updated = await prisma.nexaKnowledgeDocument.update({
      where: { id: documentId },
      data: {
        status: 'indexed',
        statusMessage: `Terindeks: ${chunks.length} potongan (${model}).`,
        enabled: true,
        embeddingProvider: provider,
        embeddingModel: model,
        chunkCount: chunks.length,
        wordCount: extracted.wordCount,
        pageCount: extracted.pageCount,
        checksum: createHash('sha256').update(buffer).digest('hex'),
        lastIndexedAt: new Date(),
        approvedAt: doc.approvedAt ?? new Date(),
      },
    });
    return updated;
  } catch (error) {
    await prisma.nexaKnowledgeDocument.update({
      where: { id: documentId },
      data: { status: 'failed', statusMessage: failureMessage(error), enabled: false },
    }).catch(() => {});
    throw error;
  }
}
