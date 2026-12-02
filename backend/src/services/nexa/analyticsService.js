import { prisma } from '../../db.js';
import { jakartaToday } from '../../utils/date.js';

// Tanggal bisnis Asia/Jakarta: DATE = tengah malam UTC untuk tanggal Jakarta,
// sama seperti `site_visitors` dan `ai_daily_attempts`. Nilai ini hanya untuk
// pengelompokan, bukan penanda waktu kejadian.
export function dayKey(date = new Date()) {
  return jakartaToday(date);
}

// Tanggal (YYYY-MM-DD) -> DATE untuk agregasi rentang.
export function dayRange(startDate, endDate) {
  const gte = startDate ? dayKey(new Date(startDate)) : undefined;
  // endDate inklusif: tambah 1 hari lalu pakai `lt`.
  const lt = endDate ? new Date(dayKey(new Date(endDate)).getTime() + 24 * 60 * 60 * 1000) : undefined;
  if (!gte && !lt) return undefined;
  return { ...(gte ? { gte } : {}), ...(lt ? { lt } : {}) };
}

/**
 * Mencatat satu kejadian penggunaan AI. Best-effort: kegagalan pencatatan TIDAK
 * boleh menggagalkan respons chat, jadi semua error ditelan dan dilaporkan lewat
 * console tanpa isi percakapan.
 */
export async function recordUsageEvent({
  feature,
  operation = 'chat_completion',
  conversationId = null,
  nexaUserId = null,
  provider = null,
  model = null,
  success = true,
  latencyMs = null,
  inputTokens = null,
  outputTokens = null,
  at = new Date(),
}) {
  try {
    await prisma.nexaUsageEvent.create({
      data: {
        feature,
        operation,
        conversationId,
        nexaUserId,
        provider,
        model,
        success,
        latencyMs: Number.isFinite(latencyMs) ? Math.round(latencyMs) : null,
        inputTokens: Number.isFinite(inputTokens) ? Math.round(inputTokens) : null,
        outputTokens: Number.isFinite(outputTokens) ? Math.round(outputTokens) : null,
        day: dayKey(at),
      },
    });
    return true;
  } catch (error) {
    console.warn('[nexa-analytics] gagal mencatat usage', { feature, operation, code: error?.code });
    return false;
  }
}

const toNumber = (value) => Number(value ?? 0);

// Semua agregasi berjalan di SQL (groupBy / count), bukan memuat pesan ke Node.
export async function getAnalyticsSummary({ startDate, endDate } = {}) {
  const range = dayRange(startDate, endDate);
  const where = range ? { day: range } : {};
  const [totals, byFeature, byProvider, byModel] = await Promise.all([
    prisma.nexaUsageEvent.aggregate({
      where,
      _count: { _all: true },
      _sum: { inputTokens: true, outputTokens: true },
      _avg: { latencyMs: true },
    }),
    prisma.nexaUsageEvent.groupBy({ by: ['feature'], where, _count: { _all: true } }),
    prisma.nexaUsageEvent.groupBy({ by: ['provider'], where, _count: { _all: true } }),
    prisma.nexaUsageEvent.groupBy({ by: ['model'], where, _count: { _all: true } }),
  ]);

  const [failedCount, conversationCount, messageCount, uniqueUsers] = await Promise.all([
    prisma.nexaUsageEvent.count({ where: { ...where, success: false } }),
    prisma.nexaConversation.count({ where: range ? { day: range } : {} }),
    prisma.nexaMessage.count({
      where: {
        role: 'user',
        ...(range ? { createdAt: { gte: range.gte, ...(range.lt ? { lt: range.lt } : {}) } } : {}),
      },
    }),
    prisma.nexaUsageEvent.groupBy({ by: ['nexaUserId'], where }),
  ]);

  const total = totals._count._all;
  return {
    totalRequests: total,
    failedRequests: failedCount,
    successRate: total ? Number((((total - failedCount) / total) * 100).toFixed(2)) : null,
    inputTokens: toNumber(totals._sum.inputTokens),
    outputTokens: toNumber(totals._sum.outputTokens),
    averageLatencyMs: totals._avg.latencyMs ? Math.round(totals._avg.latencyMs) : null,
    conversations: conversationCount,
    userMessages: messageCount,
    uniqueUsers: uniqueUsers.filter((row) => row.nexaUserId).length,
    byFeature: byFeature.map((row) => ({ feature: row.feature, count: row._count._all })),
    byProvider: byProvider.map((row) => ({ provider: row.provider ?? 'unknown', count: row._count._all })),
    byModel: byModel.map((row) => ({ model: row.model ?? 'unknown', count: row._count._all })),
  };
}

// Seri harian untuk grafik. Hari tanpa data tetap muncul (0) agar grafik tidak
// bolong, dibangun dari rentang tanggal yang diminta.
export async function getDailySeries({ startDate, endDate, days = 30 } = {}) {
  const end = endDate ? new Date(endDate) : new Date();
  const start = startDate ? new Date(startDate) : new Date(end.getTime() - (Math.max(1, days) - 1) * 24 * 60 * 60 * 1000);
  const rows = await prisma.nexaUsageEvent.groupBy({
    by: ['day'],
    where: { day: dayRange(start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)) },
    _count: { _all: true },
    _sum: { inputTokens: true, outputTokens: true },
    _avg: { latencyMs: true },
  });
  const failed = await prisma.nexaUsageEvent.groupBy({
    by: ['day'],
    where: { day: dayRange(start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)), success: false },
    _count: { _all: true },
  });

  const map = new Map();
  for (const row of rows) {
    map.set(row.day.toISOString().slice(0, 10), {
      total: row._count._all,
      inputTokens: toNumber(row._sum.inputTokens),
      outputTokens: toNumber(row._sum.outputTokens),
      averageLatencyMs: row._avg.latencyMs ? Math.round(row._avg.latencyMs) : null,
      failed: 0,
    });
  }
  for (const row of failed) {
    const key = row.day.toISOString().slice(0, 10);
    const item = map.get(key) ?? { total: 0, inputTokens: 0, outputTokens: 0, averageLatencyMs: null, failed: 0 };
    item.failed = row._count._all;
    map.set(key, item);
  }

  const series = [];
  for (let cursor = new Date(dayKey(start)); cursor <= end; cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000)) {
    const key = cursor.toISOString().slice(0, 10);
    const item = map.get(key);
    series.push({
      day: key,
      total: item?.total ?? 0,
      failed: item?.failed ?? 0,
      inputTokens: item?.inputTokens ?? 0,
      outputTokens: item?.outputTokens ?? 0,
      averageLatencyMs: item?.averageLatencyMs ?? null,
    });
  }
  return series;
}

// Distribusi topik dari kolom `topic` pada pesan pengguna — tidak memuat teks.
export async function getTopicDistribution({ startDate, endDate } = {}) {
  const range = dayRange(startDate, endDate);
  const rows = await prisma.nexaMessage.groupBy({
    by: ['topic'],
    where: { role: 'user', ...(range ? { createdAt: { gte: range.gte, ...(range.lt ? { lt: range.lt } : {}) } } : {}) },
    _count: { _all: true },
    orderBy: { _count: { topic: 'desc' } },
  });
  return rows.map((row) => ({ topic: row.topic ?? 'lainnya', count: row._count._all }));
}

export async function getProviderBreakdown({ startDate, endDate } = {}) {
  const range = dayRange(startDate, endDate);
  const where = range ? { day: range } : {};
  const rows = await prisma.nexaUsageEvent.groupBy({
    by: ['provider', 'model'],
    where,
    _count: { _all: true },
    _sum: { inputTokens: true, outputTokens: true },
    _avg: { latencyMs: true },
  });
  const failed = await prisma.nexaUsageEvent.groupBy({
    by: ['provider', 'model'],
    where: { ...where, success: false },
    _count: { _all: true },
  });
  const failedMap = new Map(failed.map((row) => [`${row.provider}|${row.model}`, row._count._all]));
  return rows
    .map((row) => ({
      provider: row.provider ?? 'unknown',
      model: row.model ?? 'unknown',
      requests: row._count._all,
      failed: failedMap.get(`${row.provider}|${row.model}`) ?? 0,
      inputTokens: toNumber(row._sum.inputTokens),
      outputTokens: toNumber(row._sum.outputTokens),
      averageLatencyMs: row._avg.latencyMs ? Math.round(row._avg.latencyMs) : null,
    }))
    .sort((a, b) => b.requests - a.requests);
}

// Baris CSV untuk ekspor analitik. Header stabil (dipakai dokumentasi).
export async function exportAnalyticsRows({ startDate, endDate } = {}) {
  const [series, topics] = await Promise.all([
    getDailySeries({ startDate, endDate }),
    getTopicDistribution({ startDate, endDate }),
  ]);
  return {
    daily: series.map((row) => ({
      tanggal: row.day,
      total_permintaan: row.total,
      gagal: row.failed,
      token_masuk: row.inputTokens,
      token_keluar: row.outputTokens,
      latensi_rata_ms: row.averageLatencyMs ?? '',
    })),
    topics: topics.map((row) => ({ topik: row.topic, jumlah_pesan: row.count })),
  };
}
