import { prisma } from '../../db.js';

// Audit best-effort: kegagalan audit tidak boleh menggagalkan aksi utama,
// tetapi caller tetap dapat menunggu fungsi ini saat aksi wajib diaudit.
export async function recordNexaAudit({ actorUserId = null, action, targetType = null, targetId = null, detail = null }) {
  return prisma.nexaAuditLog.create({
    data: { actorUserId, action, targetType, targetId, detail: detail ?? undefined },
  });
}
