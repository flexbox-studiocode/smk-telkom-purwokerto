import { prisma } from '../../db.js';
import { jakartaToday } from '../../utils/date.js';

/**
 * Memastikan percakapan untuk satu sesi ada. Idempoten: request chat berulang
 * memakai baris yang sama. Denormalisasi identitas dari sesi dilakukan sekali
 * agar baris percakapan tetap lengkap walau sesi berumur pendek.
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
