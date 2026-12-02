import { prisma } from '../../db.js';
import { jakartaToday } from '../../utils/date.js';
import { sanitizeLogText } from '../aiErrors.js';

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
