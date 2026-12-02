import { prisma } from '../../db.js';
import { jakartaToday } from '../../utils/date.js';

// Tanggal bisnis Asia/Jakarta: DATE = tengah malam UTC untuk tanggal Jakarta,
// sama seperti `site_visitors` dan `ai_daily_attempts`. Nilai ini hanya untuk
// pengelompokan, bukan penanda waktu kejadian.
export function dayKey(date = new Date()) {
  return jakartaToday(date);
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
