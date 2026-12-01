import { prisma } from '../db.js';
import { HttpError, notFound } from '../utils/http.js';
import { jakartaToday } from '../utils/date.js';

// Aktivitas terakhir adalah perkiraan: update hanya ditulis bila nilai
// tercatat sudah berumur >= 5 menit. Cache proses mencegah query DB pada setiap
// request ketika trafik tinggi.
const ACTIVITY_WINDOW_MS = 5 * 60 * 1000;
const activityCache = new Map();

function pruneActivityCache(now) {
  if (activityCache.size < 5000) return;
  for (const [key, timestamp] of activityCache) {
    if (now - timestamp > ACTIVITY_WINDOW_MS) activityCache.delete(key);
  }
  if (activityCache.size >= 5000) activityCache.clear();
}

export async function recordAdminActivity(sessionId, now = Date.now()) {
  if (!sessionId) return;
  const last = activityCache.get(sessionId);
  if (last && now - last < ACTIVITY_WINDOW_MS) return;
  activityCache.set(sessionId, now);
  pruneActivityCache(now);
  try {
    await prisma.adminLoginHistory.updateMany({
      where: {
        sessionId,
        status: 'active',
        expiresAt: { gt: new Date(now) },
        OR: [{ lastActivityAt: null }, { lastActivityAt: { lte: new Date(now - ACTIVITY_WINDOW_MS) } }],
      },
      data: { lastActivityAt: new Date(now) },
    });
  } catch {
    // Best-effort: kegagalan mencatat aktivitas tidak boleh menggagalkan request.
  }
}

// Status efektif tidak hanya dibaca dari kolom `status`. Sesi `active` yang
// lewat `expiresAt` ditampilkan sebagai `expired` tanpa bergantung pada job
// pembersih yang belum tentu berjalan.
export function effectiveStatus(row, now = new Date()) {
  if (row.status === 'active' && row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return 'expired';
  return row.status;
}

export function publicLoginHistory(row, { detail = false, now = new Date() } = {}) {
  const data = {
    id: row.id,
    userId: row.userId,
    adminName: row.user?.admin?.nama ?? null,
    email: row.emailSnapshot,
    deviceType: row.deviceType,
    deviceName: row.deviceName,
    browser: row.browser,
    browserVersion: row.browserVersion,
    operatingSystem: row.operatingSystem,
    osVersion: row.osVersion,
    loginAt: row.loginAt,
    lastActivityAt: row.lastActivityAt,
    logoutAt: row.logoutAt,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    revokedBy: row.revokedBy,
    status: effectiveStatus(row, now),
    endReason: row.endReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  // IP dan User-Agent adalah data pribadi/teknis: hanya pada detail, tidak di list.
  if (detail) {
    data.ipAddress = row.ipAddress;
    data.userAgent = row.userAgent;
  }
  return data;
}

function statusFilter(status, now) {
  if (!status) return null;
  if (status === 'active') return { status: 'active', expiresAt: { gt: now } };
  if (status === 'expired') return { OR: [{ status: 'expired' }, { status: 'active', expiresAt: { lte: now } }] };
  return { status };
}

function endOfRange(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return date;
  const isMidnight = date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0;
  return isMidnight ? new Date(date.getTime() + 86_400_000 - 1) : date;
}

export function buildLoginHistoryWhere(query, now = new Date()) {
  const and = [];
  const status = statusFilter(query.status, now);
  if (status) and.push(status);
  if (query.deviceType) and.push({ deviceType: query.deviceType });
  if (query.userId) and.push({ userId: query.userId });
  if (query.search) {
    and.push({ OR: [{ emailSnapshot: { contains: query.search } }, { user: { admin: { nama: { contains: query.search } } } }] });
  }
  if (query.startDate || query.endDate) {
    const loginAt = {};
    if (query.startDate) loginAt.gte = query.startDate;
    if (query.endDate) loginAt.lte = endOfRange(query.endDate);
    and.push({ loginAt });
  }
  return and.length ? { AND: and } : {};
}

const withUser = { user: { include: { admin: true } } };

export async function listLoginHistory(query, { page, limit, skip }, now = new Date()) {
  const where = buildLoginHistoryWhere(query, now);
  const orderBy = query.sort === 'oldest' ? { loginAt: 'asc' } : { loginAt: 'desc' };
  const [rows, total] = await prisma.$transaction([
    prisma.adminLoginHistory.findMany({ where, orderBy, skip, take: limit, include: withUser }),
    prisma.adminLoginHistory.count({ where }),
  ]);
  return {
    data: rows.map((row) => publicLoginHistory(row, { now })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };
}

export async function getLoginHistory(id, now = new Date()) {
  const row = await prisma.adminLoginHistory.findUnique({ where: { id }, include: withUser });
  if (!row) throw notFound('Riwayat login tidak ditemukan.');
  return publicLoginHistory(row, { detail: true, now });
}

export async function loginHistoryStats(now = new Date()) {
  // jakartaToday() mengembalikan tanggal bisnis Asia/Jakarta sebagai tengah malam
  // UTC. Instan Jakarta 00:00:00+07:00 = nilai itu dikurangi 7 jam.
  const startToday = new Date(jakartaToday(now).getTime() - 7 * 60 * 60 * 1000);
  const [loginsToday, activeSessions, totalRecords, inactiveRecords, adminGroups, deviceGroups] = await prisma.$transaction([
    prisma.adminLoginHistory.count({ where: { loginAt: { gte: startToday } } }),
    prisma.adminLoginHistory.count({ where: { status: 'active', expiresAt: { gt: now } } }),
    prisma.adminLoginHistory.count(),
    // Inactive = semua yang bukan sesi aktif efektif (termasuk `active` yang sudah kedaluwarsa).
    prisma.adminLoginHistory.count({ where: { OR: [{ status: { in: ['logged_out', 'expired', 'revoked'] } }, { status: 'active', expiresAt: { lte: now } }] } }),
    prisma.adminLoginHistory.groupBy({ by: ['userId'], where: { userId: { not: null } } }),
    prisma.adminLoginHistory.groupBy({ by: ['deviceName', 'browser', 'operatingSystem'] }),
  ]);
  // Opsi filter admin: akun berbeda yang punya riwayat login, diambil dari
  // relasi user agar nama terbaru tetap tampil walau email berubah.
  const adminIds = adminGroups.map((group) => group.userId).filter(Boolean);
  const admins = adminIds.length
    ? await prisma.user.findMany({
      where: { id: { in: adminIds } },
      select: { id: true, email: true, admin: { select: { nama: true } } },
      orderBy: { email: 'asc' },
    })
    : [];
  return {
    loginsToday,
    activeSessions,
    totalRecords,
    inactiveRecords,
    devices: deviceGroups.length,
    admins: adminGroups.length,
    adminOptions: admins.map((admin) => ({ id: admin.id, name: admin.admin?.nama ?? null, email: admin.email })),
    generatedAt: now,
  };
}

export async function deleteLoginHistory(id, actorUserId, now = new Date()) {
  const history = await prisma.adminLoginHistory.findUnique({ where: { id } });
  if (!history) throw notFound('Riwayat login tidak ditemukan.');
  const activeSession = effectiveStatus(history, now) === 'active';
  await prisma.$transaction(async (tx) => {
    // Sesi autentikasi sengaja TIDAK disentuh: menghapus audit bukan logout.
    await tx.adminLoginHistory.delete({ where: { id } });
    await tx.adminLoginHistoryDeletion.create({
      data: { actorUserId: actorUserId ?? null, scope: 'single', deletedCount: 1, deletedActiveCount: activeSession ? 1 : 0, createdAt: now },
    });
  });
  return { id, activeSession };
}

export async function bulkDeleteLoginHistory(scope, actorUserId, now = new Date()) {
  const where = scope === 'inactive'
    ? { NOT: { status: 'active', expiresAt: { gt: now } } }
    : {};
  const result = await prisma.$transaction(async (tx) => {
    const rows = await tx.adminLoginHistory.findMany({ where, select: { status: true, expiresAt: true } });
    const activeCount = rows.filter((row) => effectiveStatus(row, now) === 'active').length;
    const deleted = await tx.adminLoginHistory.deleteMany({ where });
    if (deleted.count > 0) {
      await tx.adminLoginHistoryDeletion.create({
        data: { actorUserId: actorUserId ?? null, scope, deletedCount: deleted.count, deletedActiveCount: activeCount, createdAt: now },
      });
    }
    return { deletedCount: deleted.count, activeCount };
  });
  return { scope, deletedCount: result.deletedCount, deletedActiveCount: result.activeCount };
}

export async function revokeLoginHistory(id, actorUserId, now = new Date()) {
  const history = await prisma.adminLoginHistory.findUnique({ where: { id } });
  if (!history) throw notFound('Riwayat login tidak ditemukan.');
  if (effectiveStatus(history, now) !== 'active') {
    throw new HttpError(409, 'Sesi ini sudah tidak aktif sehingga tidak dapat dicabut.', 'session_not_active');
  }
  const session = await prisma.session.findUnique({ where: { id: history.sessionId } });
  // Hanya sesi yang tertaut ke baris riwayat ini yang dihapus; ID lain tidak
  // pernah disentuh walaupun ada kecocokan parsial.
  const self = Boolean(session && history.userId && session.userId === actorUserId);
  await prisma.$transaction(async (tx) => {
    await tx.adminLoginHistory.update({
      where: { id },
      data: { status: 'revoked', endReason: 'revoked', revokedAt: now, revokedBy: actorUserId, lastActivityAt: now },
    });
    if (session) await tx.session.deleteMany({ where: { id: session.id } });
  });
  return { id, self };
}


