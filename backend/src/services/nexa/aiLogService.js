import { prisma } from '../../db.js';
import { jakartaToday } from '../../utils/date.js';
import { AI_ERROR_CODES, sanitizeLogText } from '../aiErrors.js';

// Batas panjang pesan error untuk mencegah log gonjang-ganjing dari provider.
const MAX_ERROR_LENGTH = 1000;

export function normalizeProviderLog({
  feature,
  operation = 'chat_completion',
  provider = null,
  model = null,
  requestId = null,
  status = 'success',
  httpStatus = null,
  latencyMs = null,
  inputTokens = null,
  outputTokens = null,
  costEstimate = null,
  errorCategory = null,
  errorMessage = null,
  conversationId = null,
  nexaUserId = null,
  at = new Date(),
}) {
  return {
    requestId: requestId ? String(requestId).slice(0, 40) : null,
    feature,
    operation,
    provider,
    model,
    status,
    httpStatus: Number.isFinite(httpStatus) ? httpStatus : null,
    latencyMs: Number.isFinite(latencyMs) ? Math.round(latencyMs) : null,
    inputTokens: Number.isFinite(inputTokens) ? Math.round(inputTokens) : null,
    outputTokens: Number.isFinite(outputTokens) ? Math.round(outputTokens) : null,
    costEstimate: costEstimate ? String(costEstimate).slice(0, 12) : null,
    errorCategory: errorCategory ? String(errorCategory).slice(0, 60) : null,
    errorMessage: errorMessage ? sanitizeLogText(errorMessage).slice(0, MAX_ERROR_LENGTH) : null,
    conversationId,
    nexaUserId,
    day: jakartaToday(at),
  };
}

export async function recordProviderLog(input) {
  try {
    await prisma.nexaProviderLog.create({ data: normalizeProviderLog(input) });
    return true;
  } catch (error) {
    console.warn('[nexa-ai-log] gagal mencatat log provider', { code: error?.code, feature: input?.feature });
    return false;
  }
}

export function listProviderLogs({
  page = 1,
  limit = 20,
  feature = '',
  operation = '',
  provider = '',
  model = '',
  status = '',
  errorCategory = '',
  startDate = '',
  endDate = '',
  sort = 'newest',
} = {}) {
  const where = {
    ...(feature ? { feature } : {}),
    ...(operation ? { operation } : {}),
    ...(provider ? { provider } : {}),
    ...(model ? { model } : {}),
    ...(status ? { status } : {}),
    ...(errorCategory ? { errorCategory } : {}),
    ...(startDate || endDate
      ? { createdAt: { ...(startDate ? { gte: new Date(startDate) } : {}), ...(endDate ? { lt: new Date(new Date(endDate).getTime() + 24 * 60 * 60 * 1000) } : {}) } }
      : {}),
  };
  const orderBy = sort === 'oldest' ? { createdAt: 'asc' } : { createdAt: 'desc' };
  return prisma.$transaction([
    prisma.nexaProviderLog.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        requestId: true,
        feature: true,
        operation: true,
        provider: true,
        model: true,
        status: true,
        httpStatus: true,
        latencyMs: true,
        inputTokens: true,
        outputTokens: true,
        costEstimate: true,
        errorCategory: true,
        errorMessage: true,
        createdAt: true,
      },
    }),
    prisma.nexaProviderLog.count({ where }),
  ]).then(([rows, total]) => ({ data: rows, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }));
}

export async function getProviderLogSummary({ startDate, endDate } = {}) {
  const where = { ...(startDate || endDate ? { createdAt: { ...(startDate ? { gte: new Date(startDate) } : {}), ...(endDate ? { lt: new Date(new Date(endDate).getTime() + 24 * 60 * 60 * 1000) } : {}) } } : {}) };
  const [total, failed, byError] = await Promise.all([
    prisma.nexaProviderLog.count({ where }),
    prisma.nexaProviderLog.count({ where: { ...where, status: 'error' } }),
    prisma.nexaProviderLog.groupBy({ by: ['errorCategory'], where: { ...where, status: 'error' }, _count: { _all: true }, orderBy: { _count: { errorCategory: 'desc' } } }),
  ]);
  return { total, failed, errorCategories: byError.map((row) => ({ category: row.errorCategory ?? 'UNKNOWN', count: row._count._all })) };
}

export function deleteProviderLogs({ ids = [] }) {
  return prisma.nexaProviderLog.deleteMany({ where: { id: { in: ids } } });
}

export function deleteAllProviderLogs() {
  return prisma.nexaProviderLog.deleteMany({});
}

export { AI_ERROR_CODES };
