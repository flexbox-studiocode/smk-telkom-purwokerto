// Logika filter murni untuk export konten (tanpa Prisma), agar dapat diuji
// tanpa koneksi database. Nama field berasal dari models.js, bukan input klien.

const DAY_MS = 24 * 60 * 60 * 1000;
const startOfDayUtc = (dateStr) => new Date(`${dateStr}T00:00:00.000Z`);
const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);

export const EXPORT_FORMATS = ['sql', 'json', 'markdown', 'wordpress_wxr'];
export const EXPORT_STATUSES = ['all', 'draft', 'published'];

/**
 * Membangun klausa `where` Prisma dari filter yang sudah divalidasi.
 * @param {import('./models.js').CATEGORY_DEFINITIONS[string]} def
 * @param {{ status: string, dateFrom: string|null, dateTo: string|null }} filters
 */
export function buildWhere(def, { status, dateFrom, dateTo }) {
  const where = {};

  // BKK memakai enum aktif/ditutup, jadi filter draft/published tidak dipaksakan.
  if (def.statusFilterable && (status === 'draft' || status === 'published')) {
    where.status = status;
  }

  if (!dateFrom && !dateTo) return where;

  const range = {};
  if (dateFrom) range.gte = startOfDayUtc(dateFrom);
  if (dateTo) range.lt = addDays(startOfDayUtc(dateTo), 1);

  const policy = def.datePolicy;

  // Event memiliki tanggal mulai dan selesai: pakai irisan rentang.
  if (policy.rangeEnd) {
    const and = [];
    if (dateTo) and.push({ [policy.primary]: { lt: range.lt } });
    if (dateFrom) {
      and.push({
        OR: [
          { [policy.rangeEnd]: { gte: range.gte } },
          { [policy.rangeEnd]: null, [policy.primary]: { gte: range.gte } },
        ],
      });
    }
    if (and.length) where.AND = and;
    return where;
  }

  // Kolom tanggal nullable (pengumuman.tanggal, bkk.deadline) memakai
  // created_at sebagai fallback agar record tanpa tanggal tidak hilang diam-diam.
  if (policy.fallback) {
    where.OR = [
      { [policy.primary]: range },
      { [policy.primary]: null, [policy.fallback]: range },
    ];
    return where;
  }

  where[policy.primary] = range;
  return where;
}

export function normalizeFilters({ status = 'all', dateFrom = null, dateTo = null } = {}) {
  return {
    status: EXPORT_STATUSES.includes(status) ? status : 'all',
    dateFrom: dateFrom || null,
    dateTo: dateTo || null,
  };
}