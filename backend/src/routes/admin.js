import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { requireNexaPermission } from '../middleware/nexaPermission.js';
import { asyncHandler, badRequest, HttpError, parsePagination } from '../utils/http.js';
import { AI_CONFIG_ENCRYPTION_VERSION, decryptAiApiKey, encryptAiApiKey } from '../services/aiConfigCrypto.js';
import { listAiProviderModels, normalizeProvider, testAiProviderConnection, validateProviderConfig, verifyAiProviderApiKey } from '../services/aiProvider.js';
import { listAiProviders, requireAiProvider } from '../services/aiProviderRegistry.js';
import { AiProviderError, AI_ERROR_CODES, adminMessageForCode, httpStatusForCode, logProviderEvent } from '../services/aiErrors.js';
import { invalidateAiConfigCache, recordAiCheck, resolveAiConfig } from '../services/aiRuntimeConfig.js';
import { bulkDeleteLoginHistory, deleteLoginHistory, getLoginHistory, listLoginHistory, loginHistoryStats, revokeLoginHistory } from '../services/adminLoginHistoryService.js';

export const adminRouter = express.Router();
adminRouter.use(requireAuth, requireAdmin);

const aiServiceSchema = z.enum(['stela', 'nexttel']);
const optionalText = (max) => z.string().trim().max(max).optional().or(z.literal(''));
// ID provider WAJIB melewati registry allowlist sebelum apa pun disentuh.
const aiProviderSchema = z.string().trim().min(1).max(40).superRefine((value, ctx) => {
  try { requireAiProvider(value); } catch { ctx.addIssue({ code: 'custom', message: 'Provider tidak didukung.' }); }
});
// Konfigurasi yang disimpan. Nama tampilan hanya label; ID internal layanan
// (stela/nexttel) tetap menjadi kunci routing dan integrasi.
const aiConfigSchema = z.object({
  displayName: optionalText(80),
  provider: aiProviderSchema,
  endpoint: optionalText(2048),
  model: z.string().trim().min(1, 'Model wajib diisi.').max(180),
  apiKey: optionalText(4096),
  enabled: z.boolean().optional(),
});
// Draft dari form yang sedang diedit; dipakai uji/verifikasi/daftar model.
const aiDraftSchema = z.object({
  provider: aiProviderSchema,
  endpoint: optionalText(2048),
  model: optionalText(180),
  apiKey: optionalText(4096),
});
const aiLimit = (limit, error) => rateLimit({ windowMs: 60 * 1000, limit, standardHeaders: true, legacyHeaders: false, message: { error, code: 'rate_limited' } });
// Semua pemeriksaan memanggil API provider berbayar, jadi dibatasi per menit.
const aiTestLimit = aiLimit(10, 'Terlalu banyak uji koneksi. Coba lagi nanti.');
const aiDiscoveryLimit = aiLimit(10, 'Terlalu banyak permintaan daftar model. Coba lagi nanti.');
const aiVerifyLimit = aiLimit(10, 'Terlalu banyak verifikasi API key. Coba lagi nanti.');

const nexaUserQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  search: z.string().trim().max(100).optional(),
  category: z.enum(['sekolah', 'instansi']).optional(),
}).strict();
const nexaUserPublic = (row, { detail = false } = {}) => ({
  id: row.id,
  fullName: row.fullName,
  organization: row.organization,
  category: row.category,
  age: row.age,
  createdAt: row.createdAt,
  retentionUntil: row.retentionUntil,
  retentionStatus: row.retentionUntil > new Date() ? 'active' : 'expired',
  ...(detail ? { phone: row.phone, consentAt: row.consentAt, consentVersion: row.consentVersion, updatedAt: row.updatedAt } : {}),
});

adminRouter.get('/nexa-users', requireNexaPermission('nexa.users.read'), asyncHandler(async (req, res) => {
  const query = nexaUserQuerySchema.parse(req.query);
  const { page, limit, skip } = parsePagination(query);
  const where = {
    ...(query.category ? { category: query.category } : {}),
    ...(query.search ? { fullName: { contains: query.search } } : {}),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.nexaUser.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.nexaUser.count({ where }),
  ]);
  res.json({ data: rows.map((row) => nexaUserPublic(row)), pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}));

adminRouter.get('/nexa-users/:id', requireNexaPermission('nexa.users.read'), asyncHandler(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const row = await prisma.nexaUser.findUnique({ where: { id } });
  if (!row) throw new HttpError(404, 'Data pengguna NEXA tidak ditemukan.', 'not_found');
  res.json({ data: nexaUserPublic(row, { detail: true }) });
}));

// Deletion is transactional: revoke sessions first, remove conversations/messages,
// then remove profile. Usage/provider logs remain minimal audit history with FK set null.
adminRouter.delete('/nexa-users/:id', requireNexaPermission('nexa.users.delete'), asyncHandler(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const row = await prisma.nexaUser.findUnique({ where: { id }, select: { id: true, fullName: true } });
  if (!row) throw new HttpError(404, 'Data pengguna NEXA tidak ditemukan.', 'not_found');
  const result = await prisma.$transaction(async (tx) => {
    const sessions = await tx.nexaSession.findMany({ where: { nexaUserId: id }, select: { id: true } });
    const conversationIds = (await tx.nexaConversation.findMany({ where: { nexaUserId: id }, select: { id: true } })).map(({ id: value }) => value);
    if (conversationIds.length) await tx.nexaConversation.deleteMany({ where: { id: { in: conversationIds } } });
    await tx.nexaSession.deleteMany({ where: { nexaUserId: id } });
    await tx.nexaUser.delete({ where: { id } });
    await tx.nexaAuditLog.create({ data: { actorUserId: req.user.id, action: 'nexa_user_deleted', targetType: 'nexa_user', detail: { sessionCount: sessions.length, conversationCount: conversationIds.length } } });
    return { sessions: sessions.length, conversations: conversationIds.length };
  });
  res.json({ data: { id, deleted: true, ...result } });
}));

// Bentuk publik: tidak pernah memuat API key atau ciphertext-nya.
const aiPublic = (row) => row ? {
  service: row.feature,
  displayName: row.displayName,
  provider: row.provider,
  endpoint: row.endpoint,
  model: row.model,
  enabled: row.enabled,
  configured: Boolean(row.encryptedApiKey),
  encryptionVersion: row.encryptionVersion,
  lastCheckCode: row.lastCheckCode,
  lastCheckedAt: row.lastCheckedAt,
  updatedAt: row.updatedAt,
} : null;
// Layanan yang belum dikonfigurasi tetap mengembalikan objek (bukan null).
const aiPublicEmpty = (service) => ({ service, displayName: null, provider: null, endpoint: null, model: null, enabled: false, configured: false, lastCheckCode: null, lastCheckedAt: null, updatedAt: null });

adminRouter.get('/ai-settings', asyncHandler(async (_req, res) => {
  const rows = await prisma.aiProviderConfig.findMany({ orderBy: { feature: 'asc' } });
  res.json({ data: ['stela', 'nexttel'].map((service) => aiPublic(rows.find((row) => row.feature === service) || null) ?? aiPublicEmpty(service)) });
}));

// Metadata provider untuk UI. Tidak memuat endpoint/key/model tersimpan.
adminRouter.get('/ai-settings/providers', asyncHandler(async (_req, res) => {
  res.json({ data: listAiProviders() });
}));

const credentialMissing = (message) => new HttpError(400, message, AI_ERROR_CODES.CREDENTIAL_MISSING);
const decryptStored = (row) => {
  try { return decryptAiApiKey(row.encryptedApiKey); } catch { throw new HttpError(400, adminMessageForCode(AI_ERROR_CODES.DECRYPTION_FAILED), AI_ERROR_CODES.DECRYPTION_FAILED); }
};

/**
 * Menyiapkan konfigurasi draft untuk uji/verifikasi/daftar model tanpa
 * menyimpan apa pun. Key yang sedang diketik dipakai bila ada; bila kosong,
 * key tersimpan didekripsi di server (tidak pernah dikirim ke browser).
 * `matchesStored` true bila draft identik dengan konfigurasi tersimpan,
 * sehingga hasilnya boleh direkam sebagai status layanan.
 */
async function prepareDraft(service, body, requiredMessage) {
  let normalized;
  try { normalized = validateProviderConfig({ provider: body.provider, endpoint: body.endpoint, model: body.model || 'placeholder' }); } catch (error) { throw badRequest(error.message); }
  const existing = await prisma.aiProviderConfig.findUnique({ where: { feature: service } });
  let apiKey = body.apiKey || null;
  if (!apiKey && existing?.encryptedApiKey) apiKey = decryptStored(existing);
  if (!apiKey && !existing) apiKey = (await resolveAiConfig(service))?.apiKey || null;
  if (!apiKey) throw credentialMissing(requiredMessage);
  const matchesStored = !body.apiKey && Boolean(existing?.encryptedApiKey)
    && normalizeProvider(existing.provider) === normalized.provider
    && existing.endpoint === normalized.endpoint
    && existing.model === normalized.model;
  return { normalized, apiKey, matchesStored };
}

function sendProviderFailure(res, event, normalized, error) {
  const code = error instanceof AiProviderError ? error.code : AI_ERROR_CODES.PROVIDER_UNAVAILABLE;
  logProviderEvent('warn', event, { provider: normalized.provider, model: normalized.model, code, status: error?.status || 0, requestId: error?.requestId, detail: error?.detail });
  // `detail` = pesan provider yang sudah disensor, membantu admin mendiagnosis.
  res.status(httpStatusForCode(code)).json({ error: adminMessageForCode(code), code, detail: error?.detail ?? null });
}

// Muat daftar model: non-destruktif, hanya membaca dari provider.
adminRouter.post('/ai-settings/:service/models', aiDiscoveryLimit, asyncHandler(async (req, res) => {
  const service = aiServiceSchema.parse(req.params.service);
  const body = aiDraftSchema.parse(req.body);
  const adapter = requireAiProvider(body.provider);
  if (!adapter.supportsModelList) return res.json({ data: { service, provider: adapter.id, supported: false, models: [] } });
  const { normalized, apiKey } = await prepareDraft(service, body, 'Masukkan API key untuk memuat daftar model.');
  try {
    const result = await listAiProviderModels({ ...normalized, apiKey }, { timeoutMs: 12000 });
    res.json({ data: { service, provider: adapter.id, supported: result.supported, models: result.models } });
  } catch (error) {
    sendProviderFailure(res, 'ai_models_failed', normalized, error);
  }
}));

// Uji koneksi: endpoint provider dapat dijangkau. Non-destruktif.
adminRouter.post('/ai-settings/:service/test', aiTestLimit, asyncHandler(async (req, res) => {
  const service = aiServiceSchema.parse(req.params.service);
  const body = aiDraftSchema.parse(req.body);
  const { normalized, apiKey } = await prepareDraft(service, body, 'Masukkan API key untuk menguji koneksi.');
  try {
    const result = await testAiProviderConnection({ ...normalized, apiKey }, { timeoutMs: 10000 });
    const message = result.accepted
      ? 'Endpoint provider terjangkau dan merespons.'
      : `Endpoint terjangkau, tetapi provider menolak permintaan: ${adminMessageForCode(result.code)}`;
    res.json({ data: { service, reachable: true, accepted: result.accepted, code: result.code ?? null, message, detail: result.detail ?? null } });
  } catch (error) {
    sendProviderFailure(res, 'ai_test_failed', normalized, error);
  }
}));

// Check API Key: satu tombol untuk memeriksa kredensial dan, bila model diisi,
// akses ke model tersebut. Non-destruktif: provider/model/key/enabled tidak
// berubah. Status pemeriksaan konfigurasi tersimpan boleh direkam sebagai
// metadata (bukan perubahan konfigurasi) agar kartu layanan menampilkan hasil
// terakhir yang jujur.
adminRouter.post('/ai-settings/:service/verify', aiVerifyLimit, asyncHandler(async (req, res) => {
  const service = aiServiceSchema.parse(req.params.service);
  const body = aiDraftSchema.parse(req.body);
  const { normalized, apiKey, matchesStored } = await prepareDraft(service, body, 'Masukkan API key untuk pemeriksaan.');
  const model = normalized.model === 'placeholder' ? null : normalized.model;
  try {
    // Tanpa model: cukup buktikan kredensial diterima dengan discovery model.
    // Dengan model: lakukan satu inference minimal untuk membuktikan akses.
    if (!model) {
      const result = await listAiProviderModels({ ...normalized, apiKey }, { timeoutMs: 15000 });
      if (matchesStored) await recordAiCheck(service, 'OK');
      return res.json({
        data: {
          service,
          provider: normalized.provider,
          model: null,
          verified: true,
          credentialsValid: true,
          modelAccess: 'not_checked',
          modelCount: Array.isArray(result.models) ? result.models.length : 0,
          supported: result.supported !== false,
          recorded: matchesStored,
          message: 'API key valid. Akses model belum diuji karena model belum dipilih.',
        },
      });
    }
    await verifyAiProviderApiKey({ ...normalized, apiKey }, { timeoutMs: 20000 });
    if (matchesStored) await recordAiCheck(service, 'OK');
    res.json({
      data: {
        service,
        provider: normalized.provider,
        model,
        verified: true,
        credentialsValid: true,
        modelAccess: 'verified',
        recorded: matchesStored,
        message: 'API key valid dan model dapat digunakan.',
      },
    });
  } catch (error) {
    if (matchesStored && error instanceof AiProviderError) await recordAiCheck(service, error.code);
    sendProviderFailure(res, 'ai_verify_failed', normalized, error);
  }
}));

adminRouter.put('/ai-settings/:service', asyncHandler(async (req, res) => {
  const service = aiServiceSchema.parse(req.params.service);
  const body = aiConfigSchema.parse(req.body);
  let normalized;
  try { normalized = validateProviderConfig(body); } catch (error) { throw badRequest(error.message); }
  const existing = await prisma.aiProviderConfig.findUnique({ where: { feature: service } });

  // Key kosong = pertahankan key tersimpan. Key tersimpan tidak pernah ditimpa
  // string kosong/null melalui endpoint ini (penghapusan hanya lewat DELETE).
  if (!body.apiKey && !existing?.encryptedApiKey) throw credentialMissing('API key wajib diisi saat konfigurasi pertama kali.');
  if (!body.apiKey) decryptStored(existing);

  let encryptedApiKey;
  if (body.apiKey) {
    try { encryptedApiKey = encryptAiApiKey(body.apiKey); } catch (error) { throw badRequest(error.message); }
  }
  // Perubahan yang memengaruhi koneksi membuat status kembali "belum terverifikasi".
  const connectionChanged = !existing || Boolean(body.apiKey)
    || normalizeProvider(existing.provider) !== normalized.provider
    || existing.endpoint !== normalized.endpoint
    || existing.model !== normalized.model;
  const data = {
    feature: service,
    displayName: body.displayName || null,
    provider: normalized.provider,
    endpoint: normalized.endpoint,
    model: normalized.model,
    enabled: body.enabled ?? existing?.enabled ?? false,
    updatedBy: req.user.id,
    encryptionVersion: encryptedApiKey ? AI_CONFIG_ENCRYPTION_VERSION : existing?.encryptionVersion ?? null,
    ...(encryptedApiKey ? { encryptedApiKey } : {}),
    ...(connectionChanged ? { lastCheckCode: null, lastCheckedAt: null } : {}),
  };
  const row = existing
    ? await prisma.aiProviderConfig.update({ where: { feature: service }, data })
    : await prisma.aiProviderConfig.create({ data });
  invalidateAiConfigCache();
  res.json({ data: aiPublic(row) });
}));

// Aktifkan/nonaktifkan tanpa menyentuh API key.
adminRouter.patch('/ai-settings/:service/status', asyncHandler(async (req, res) => {
  const service = aiServiceSchema.parse(req.params.service);
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  const existing = await prisma.aiProviderConfig.findUnique({ where: { feature: service } });
  if (!existing) throw badRequest('Konfigurasi layanan belum tersedia.');
  if (enabled && !existing.encryptedApiKey) throw credentialMissing('Layanan tidak dapat diaktifkan sebelum API key disimpan.');
  const row = await prisma.aiProviderConfig.update({ where: { feature: service }, data: { enabled, updatedBy: req.user.id } });
  invalidateAiConfigCache();
  res.json({ data: aiPublic(row) });
}));

// Hapus key HANYA milik layanan ini dan nonaktifkan layanannya. Selama baris
// database ada, fallback environment tidak dipakai.
adminRouter.delete('/ai-settings/:service/key', asyncHandler(async (req, res) => {
  const service = aiServiceSchema.parse(req.params.service);
  const existing = await prisma.aiProviderConfig.findUnique({ where: { feature: service } });
  if (!existing) throw badRequest('Konfigurasi layanan belum tersedia.');
  const row = await prisma.aiProviderConfig.update({ where: { feature: service }, data: { encryptedApiKey: null, encryptionVersion: null, enabled: false, lastCheckCode: null, lastCheckedAt: null, updatedBy: req.user.id } });
  invalidateAiConfigCache();
  res.json({ data: aiPublic(row), fallback: { environment: false } });
}));

adminRouter.get('/dashboard', asyncHandler(async (_req, res) => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const [
    berita, pengumuman, prestasi, bkk, bkkAktif, ppdb, event, hallOfFame, studentProject, wordpress,
    beritaDraft, pengumumanDraft, prestasiDraft, eventDraft, hallOfFameDraft, studentProjectDraft,
    wordpressPending, wordpressReady,
    recentPpdb, recentBerita, recentPengumuman, upcomingEvents,
  ] = await prisma.$transaction([
    prisma.berita.count(),
    prisma.pengumuman.count(),
    prisma.prestasi.count(),
    prisma.bkk.count(),
    prisma.bkk.count({ where: { status: 'aktif' } }),
    prisma.ppdb.count(),
    prisma.event.count(),
    prisma.hallOfFame.count(),
    prisma.studentProject.count(),
    prisma.wordPressArchiveItem.count(),
    prisma.berita.count({ where: { status: 'draft' } }),
    prisma.pengumuman.count({ where: { status: 'draft' } }),
    prisma.prestasi.count({ where: { status: 'draft' } }),
    prisma.event.count({ where: { status: 'draft' } }),
    prisma.hallOfFame.count({ where: { status: 'draft' } }),
    prisma.studentProject.count({ where: { status: 'draft' } }),
    prisma.wordPressArchiveItem.count({ where: { reviewStatus: 'pending_review' } }),
    prisma.wordPressArchiveItem.count({ where: { reviewStatus: 'ready' } }),
    prisma.ppdb.findMany({ orderBy: { createdAt: 'desc' }, take: 10 }),
    prisma.berita.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, judul: true, penulis: true, status: true, createdAt: true } }),
    prisma.pengumuman.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, judul: true, status: true, createdAt: true } }),
    prisma.event.findMany({ where: { status: 'published', tanggalMulai: { gte: startOfToday } }, orderBy: { tanggalMulai: 'asc' }, take: 5, select: { id: true, judul: true, kategori: true, tanggalMulai: true, lokasi: true } }),
  ]);
  res.json({
    counts: {
      berita, pengumuman, prestasi, bkk, bkkAktif, ppdb, event, hallOfFame, studentProject, wordpress,
      drafts: { berita: beritaDraft, pengumuman: pengumumanDraft, prestasi: prestasiDraft, event: eventDraft, hallOfFame: hallOfFameDraft, studentProject: studentProjectDraft },
      wordpressPending, wordpressReady,
    },
    recentPpdb, recentBerita, recentPengumuman, upcomingEvents,
  });
}));

// Pencarian lintas konten untuk header dashboard. Hasil sengaja dibatasi
// (limit kecil) supaya browser tidak mengunduh seluruh isi CMS sekaligus.
const searchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Kata kunci minimal 2 karakter.').max(80),
  limit: z.coerce.number().int().min(1).max(10).default(5),
});

adminRouter.get('/search', asyncHandler(async (req, res) => {
  const { q, limit } = searchQuerySchema.parse(req.query);
  const like = { contains: q };
  const [berita, pengumuman, prestasi, bkk, events, hallOfFame, projects, wordpress] = await prisma.$transaction([
    prisma.berita.findMany({ where: { judul: like }, orderBy: { updatedAt: 'desc' }, take: limit, select: { id: true, judul: true, status: true } }),
    prisma.pengumuman.findMany({ where: { judul: like }, orderBy: { updatedAt: 'desc' }, take: limit, select: { id: true, judul: true, status: true } }),
    prisma.prestasi.findMany({ where: { judul: like }, orderBy: { updatedAt: 'desc' }, take: limit, select: { id: true, judul: true, status: true } }),
    prisma.bkk.findMany({ where: { OR: [{ posisi: like }, { perusahaan: like }] }, orderBy: { updatedAt: 'desc' }, take: limit, select: { id: true, posisi: true, perusahaan: true, status: true } }),
    prisma.event.findMany({ where: { judul: like }, orderBy: { tanggalMulai: 'desc' }, take: limit, select: { id: true, judul: true, status: true } }),
    prisma.hallOfFame.findMany({ where: { nama: like }, orderBy: { updatedAt: 'desc' }, take: limit, select: { id: true, nama: true, status: true } }),
    prisma.studentProject.findMany({ where: { judul: like }, orderBy: { updatedAt: 'desc' }, take: limit, select: { id: true, judul: true, status: true } }),
    prisma.wordPressArchiveItem.findMany({ where: { title: like }, orderBy: { updatedAt: 'desc' }, take: limit, select: { id: true, title: true, reviewStatus: true } }),
  ]);
  const statusText = (status) => status === 'published' ? 'Terbit' : status === 'draft' ? 'Draft' : String(status || '');
  const query = encodeURIComponent(q);
  res.json({
    query: q,
    data: [
      ...berita.map((row) => ({ type: 'berita', label: 'Berita', id: row.id, title: row.judul, subtitle: statusText(row.status), to: `/dashboard/berita?cari=${query}` })),
      ...pengumuman.map((row) => ({ type: 'pengumuman', label: 'Pengumuman', id: row.id, title: row.judul, subtitle: statusText(row.status), to: `/dashboard/pengumuman?cari=${query}` })),
      ...prestasi.map((row) => ({ type: 'prestasi', label: 'Prestasi', id: row.id, title: row.judul, subtitle: statusText(row.status), to: `/dashboard/prestasi?cari=${query}` })),
      ...bkk.map((row) => ({ type: 'bkk', label: 'BKK', id: row.id, title: `${row.posisi} — ${row.perusahaan}`, subtitle: row.status === 'aktif' ? 'Aktif' : 'Ditutup', to: `/dashboard/bkk?cari=${query}` })),
      ...events.map((row) => ({ type: 'event', label: 'Event', id: row.id, title: row.judul, subtitle: statusText(row.status), to: `/dashboard/kalender?cari=${query}` })),
      ...hallOfFame.map((row) => ({ type: 'hall-of-fame', label: 'Hall of Fame', id: row.id, title: row.nama, subtitle: statusText(row.status), to: `/dashboard/hall-of-fame?cari=${query}` })),
      ...projects.map((row) => ({ type: 'project-showcase', label: 'Project Showcase', id: row.id, title: row.judul, subtitle: statusText(row.status), to: `/dashboard/project-showcase?cari=${query}` })),
      ...wordpress.map((row) => ({ type: 'wordpress', label: 'Konten WordPress', id: row.id, title: row.title, subtitle: row.reviewStatus, to: `/dashboard/wordpress/library?cari=${query}` })),
    ],
  });
}));

adminRouter.get('/ppdb', asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const where = req.query.status ? { status: req.query.status } : {};
  const [data, total] = await prisma.$transaction([
    prisma.ppdb.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
    prisma.ppdb.count({ where }),
  ]);
  res.json({ data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}));

adminRouter.patch('/ppdb/:id/status', asyncHandler(async (req, res) => {
  const allowed = ['menunggu', 'diproses', 'diterima', 'ditolak'];
  const { status, catatanAdmin } = req.body;
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Status tidak valid.' });
  const data = await prisma.ppdb.update({ where: { id: req.params.id }, data: { status, catatanAdmin: catatanAdmin ?? undefined } });
  res.json({ data });
}));

// ── Riwayat login admin ──
// Semua route di bawah sudah berada di belakang requireAuth + requireAdmin
// (adminRouter.use di atas). `/stats` didaftarkan sebelum `/:id` supaya tidak
// dianggap sebagai parameter ID.
const isoDate = z.string().trim().refine((value) => !Number.isNaN(Date.parse(value)), 'Tanggal tidak valid.').transform((value) => new Date(value));
const loginHistoryQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'logged_out', 'expired', 'revoked']).optional(),
  deviceType: z.enum(['desktop', 'mobile', 'tablet', 'unknown']).optional(),
  userId: z.string().uuid().optional(),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  sort: z.enum(['newest', 'oldest']).optional(),
}).strict().refine((query) => !query.startDate || !query.endDate || query.startDate <= query.endDate, { message: 'Rentang tanggal tidak valid.', path: ['startDate'] });
const loginHistoryParamsSchema = z.object({ id: z.string().uuid() });
// Batas percobaan cabut sesi per admin untuk mencegah penyalahgunaan endpoint.
const revokeLimit = rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Terlalu banyak permintaan pencabutan sesi.', code: 'rate_limited' } });
const historyDeleteLimit = rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Terlalu banyak permintaan penghapusan riwayat.', code: 'rate_limited' } });
const bulkDeleteSchema = z.object({
  scope: z.enum(['inactive', 'all']),
  confirmation: z.literal(true),
}).strict();

adminRouter.get('/login-history/stats', asyncHandler(async (_req, res) => {
  res.json({ data: await loginHistoryStats() });
}));

adminRouter.get('/login-history', asyncHandler(async (req, res) => {
  const query = loginHistoryQuerySchema.parse(req.query);
  const { page, limit, skip } = parsePagination(query, { maxLimit: 100 });
  res.json(await listLoginHistory(query, { page, limit, skip }));
}));

adminRouter.get('/login-history/:id', asyncHandler(async (req, res) => {
  const { id } = loginHistoryParamsSchema.parse(req.params);
  res.json({ data: await getLoginHistory(id) });
}));

// Menghapus record audit tidak menyentuh tabel session. Sesi aktif tetap berlaku.
adminRouter.delete('/login-history/:id', historyDeleteLimit, asyncHandler(async (req, res) => {
  const { id } = loginHistoryParamsSchema.parse(req.params);
  res.json({ data: await deleteLoginHistory(id, req.user.id) });
}));

// `confirmation: true` wajib untuk kedua scope; frontend default memilih inactive.
// Scope all tetap eksplisit agar penghapusan seluruh history tidak terjadi karena
// body kosong atau nilai default tersembunyi.
adminRouter.post('/login-history/bulk-delete', historyDeleteLimit, asyncHandler(async (req, res) => {
  const input = bulkDeleteSchema.parse(req.body);
  res.json({ data: await bulkDeleteLoginHistory(input.scope, req.user.id) });
}));

adminRouter.post('/login-history/:id/revoke', revokeLimit, asyncHandler(async (req, res) => {
  const { id } = loginHistoryParamsSchema.parse(req.params);
  const { self } = await revokeLoginHistory(id, req.user.id);
  res.json({ data: { id, revoked: true, self }, message: self ? 'Sesi Anda pada perangkat ini telah dicabut. Silakan login kembali.' : 'Sesi berhasil dicabut.' });
}));


