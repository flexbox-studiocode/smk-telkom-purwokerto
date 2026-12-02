import { prisma } from '../../db.js';
import { jakartaToday, jakartaDateString } from '../../utils/date.js';
import { classifyNexaTopic } from './topicClassifier.js';
import { recordNexaAudit } from './auditService.js';

// Konversi percakapan -> bentuk publik (daftar). Nomor HP & token TIDAK pernah
// keluar; detail_hak dipakai frontend untuk menyembunyikan isi percakapan bila
// admin tak punya izin baca.
export function conversationPublic(row, { detail = false } = {}) {
  const user = row.user;
  const maskPhone = (p) => (p && p.length >= 6 ? `${p.slice(0, 3)}********${p.slice(-2)}` : null);
  return {
    id: row.id,
    sessionId: row.sessionId,
    fullName: row.fullName,
    organization: row.organization,
    category: row.category,
    age: row.age,
    phoneMasked: maskPhone(row.phone),
    status: row.status,
    provider: row.provider,
    model: row.model,
    messageCount: row.messageCount,
    topicCounts: row.topicCounts,
    startedAt: row.startedAt,
    lastActivityAt: row.lastActivityAt,
    createdAt: row.createdAt,
    ...(detail && user ? { user: { id: user.id, fullName: user.fullName, category: user.category, organization: user.organization, consentAt: user.consentAt } } : {}),
  };
}

// Satu percakapan + pesan. Hanya admin dengan izin baca percakapan yang boleh
// meminta `includeMessages=true`. Phone sebagai-simpan untuk admin berwenang.
async function conversationWithMessages(id, { includeMessages = true, includePhone = false } = {}) {
  const row = await prisma.nexaConversation.findUnique({
    where: { id },
    include: { user: true, messages: { orderBy: { createdAt: 'asc' } } },
  });
  if (!row) return null;
  return {
    ...conversationPublic(row, { detail: true }),
    phone: includePhone ? row.phone : undefined,
    messages: includeMessages
      ? row.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        topic: m.topic,
        status: m.status,
        provider: m.provider,
        model: m.model,
        errorCode: m.errorCode,
        errorDetail: m.errorDetail,
        latencyMs: m.latencyMs,
        inputTokens: m.inputTokens,
        outputTokens: m.outputTokens,
        references: m.references,
        createdAt: m.createdAt,
      }))
      : undefined,
  };
}

export async function listConversations({ page = 1, limit = 20, search = '', organization = '', startDate = '', endDate = '', provider = '', model = '', status = '', sort = 'newest' } = {}) {
  const where = {
    ...(search ? { fullName: { contains: search } } : {}),
    ...(organization ? { organization: { contains: organization } } : {}),
    ...(provider ? { provider } : {}),
    ...(model ? { model } : {}),
    ...(status ? { status } : {}),
    ...(startDate || endDate
      ? { lastActivityAt: { ...(startDate ? { gte: new Date(startDate) } : {}), ...(endDate ? { lt: new Date(new Date(endDate).getTime() + 24 * 60 * 60 * 1000) } : {}) } }
      : {}),
  };
  const orderBy = sort === 'oldest' ? { lastActivityAt: 'asc' } : { lastActivityAt: 'desc' };
  const [rows, total] = await prisma.$transaction([
    prisma.nexaConversation.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: { select: { id: true, fullName: true, category: true, organization: true, consentAt: true } },
      },
    }),
    prisma.nexaConversation.count({ where }),
  ]);
  return {
    data: rows.map((row) => conversationPublic({ ...row, fullName: row.fullName ?? row.user?.fullName, organization: row.organization ?? row.user?.organization })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

export async function getConversation(id, options = {}) {
  return conversationWithMessages(id, options);
}

/**
 * Memastikan percakapan untuk satu sesi ada. Idempoten: request chat berulang
 * memakai baris yang sama. Denormalisasi identitas dari sesi dilakukan sekali
 * agar daftar admin tidak perlu join ke sesi yang berumur pendek.
 */
export async function ensureConversation(session, { provider = null, model = null } = {}) {
  const existing = await prisma.nexaConversation.findUnique({ where: { sessionId: session.id } });
  if (existing) return existing;
  try {
    return await prisma.nexaConversation.create({
      data: {
        sessionId: session.id,
        nexaUserId: session.nexaUserId ?? null,
        fullName: session.fullName,
        phone: session.phone,
        age: session.age,
        category: session.category,
        organization: session.organization ?? null,
        provider,
        model,
        day: jakartaToday(),
      },
    });
  } catch (error) {
    if (error?.code === 'P2002') return prisma.nexaConversation.findUnique({ where: { sessionId: session.id } });
    throw error;
  }
}

async function bumpTopicCounts(conversationId, topic) {
  if (!topic) return;
  const row = await prisma.nexaConversation.findUnique({ where: { id: conversationId }, select: { topicCounts: true } });
  if (!row) return;
  const counts = { ...(row.topicCounts && typeof row.topicCounts === 'object' ? row.topicCounts : {}) };
  counts[topic] = (counts[topic] ?? 0) + 1;
  await prisma.nexaConversation.update({ where: { id: conversationId }, data: { topicCounts: counts } });
}

/**
 * Menambahkan satu pesan dan memperbarui ringkasan percakapan. Best-effort:
 * kegagalan penyimpanan TIDAK menggagalkan balasan chat (dilaporkan ke console).
 */
export async function appendMessage({
  conversationId,
  role,
  content,
  topic = null,
  status = 'sent',
  provider = null,
  model = null,
  errorCode = null,
  errorDetail = null,
  latencyMs = null,
  inputTokens = null,
  outputTokens = null,
  references = null,
}) {
  try {
    const message = await prisma.nexaMessage.create({
      data: {
        conversationId,
        role,
        content: String(content ?? '').slice(0, 100000),
        topic,
        status,
        provider,
        model,
        errorCode,
        errorDetail: errorDetail ? String(errorDetail).slice(0, 2000) : null,
        latencyMs: Number.isFinite(latencyMs) ? Math.round(latencyMs) : null,
        inputTokens: Number.isFinite(inputTokens) ? Math.round(inputTokens) : null,
        outputTokens: Number.isFinite(outputTokens) ? Math.round(outputTokens) : null,
        references: references ?? undefined,
      },
    });
    await prisma.nexaConversation.update({
      where: { id: conversationId },
      data: {
        messageCount: { increment: 1 },
        lastActivityAt: new Date(),
        ...(provider ? { provider } : {}),
        ...(model ? { model } : {}),
      },
    });
    if (role === 'user') await bumpTopicCounts(conversationId, topic);
    return message;
  } catch (error) {
    console.warn('[nexa-conversation] gagal menyimpan pesan', { conversationId, role, code: error?.code });
    return null;
  }
}

export async function deleteConversation({ id, actorUserId }) {
  const row = await prisma.nexaConversation.findUnique({ where: { id } });
  if (!row) return 0;
  // Hapus pesan via cascade + percakapan. Sesi & profil tidak ikut terhapus.
  const deleted = await prisma.nexaConversation.delete({ where: { id } });
  await recordNexaAudit({ actorUserId, action: 'conversation.delete', targetType: 'conversation', targetId: id });
  return { id, deletedAt: new Date(), messageCount: row.messageCount };
}

export async function deleteConversationsByPeriod({ scope = 'all', confirmation = false, startDate = '', endDate = '', actorUserId }) {
  if (!confirmation) return { confirmed: false };
  if (!['all', 'period'].includes(scope)) throw new Error('Invalid conversation deletion scope');
  if (scope === 'period' && !startDate && !endDate) throw new Error('Period deletion requires startDate or endDate');
  const where = {};
  if (scope === 'period' && (startDate || endDate)) {
    where.lastActivityAt = {
      ...(startDate ? { gte: new Date(startDate) } : {}),
      ...(endDate ? { lt: new Date(new Date(endDate).getTime() + 24 * 60 * 60 * 1000) } : {}),
    };
  }
  // Prisma tidak punya where kosong stabil; gunakan klausa selalu-true untuk scope=all.
  if (scope === 'all') where.lastActivityAt = { gte: new Date('1970-01-01') };
  const count = await prisma.nexaConversation.count({ where });
  const deleted = await prisma.nexaConversation.deleteMany({ where });
  await recordNexaAudit({ actorUserId, action: 'conversation.bulk-delete', targetType: 'conversation', detail: { scope, startDate, endDate, deletedCount: deleted.count } });
  return { confirmed: true, deletedCount: deleted.count, count };
}

export async function exportConversations({ search = '', organization = '', startDate = '', endDate = '', provider = '', model = '', status = '', sort = 'newest' } = {}) {
  const { data } = await listConversations({
    page: 1,
    limit: 10000,
    search, organization, startDate, endDate, provider, model, status, sort,
  });
  return data.map((row) => ({
    id: row.id,
    nama: row.fullName,
    sekolah_instansi: row.organization,
    kategori: row.category,
    status: row.status,
    provider: row.provider ?? '',
    model: row.model ?? '',
    jumlah_pesan: row.messageCount,
    mulai: row.startedAt,
    aktivitas_terakhir: row.lastActivityAt,
  }));
}

// Tanda waktu tunggal buat pemanggil di routes.
export const conversationTools = { jakartaToday, jakartaDateString, classifyNexaTopic };
