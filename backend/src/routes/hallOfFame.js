import express from 'express';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth, optionalAuth } from '../middleware/auth.js';
import { asyncHandler, notFound, parsePagination, conflict } from '../utils/http.js';
import { hallOfFameSchema, normalizeHallOfFame } from '../validators/hallOfFame.js';

export const hallOfFameRouter = express.Router();

const listWhere = (query, isAdmin) => ({
  ...(isAdmin ? (query.status && ['draft', 'published'].includes(query.status) ? { status: query.status } : {}) : { status: 'published' }),
  ...(isAdmin && query.jenisProfil && ['pelajar', 'alumni'].includes(query.jenisProfil) ? { jenisProfil: query.jenisProfil } : {}),
  ...(typeof query.search === 'string' && query.search.trim()
    ? { nama: { contains: query.search.trim().slice(0, 180) } }
    : {}),
});

const sortFor = (sort) => (sort === 'tahun' ? { tahunLulus: 'desc' } : { urutan: 'asc' });

async function assertOrderAvailable(urutan, excludeId = null) {
  const existing = await prisma.hallOfFame.findFirst({ where: { urutan, ...(excludeId ? { NOT: { id: excludeId } } : {}) }, select: { id: true, nama: true } });
  if (existing) {
    throw conflict('Nomor urutan ini sudah digunakan oleh profil Hall of Fame lain. Silakan gunakan nomor urutan yang berbeda.', 'ORDER_ALREADY_USED');
  }
}

hallOfFameRouter.get('/', optionalAuth, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const where = listWhere(req.query, req.isAdmin);
  const [data, total] = await prisma.$transaction([
    prisma.hallOfFame.findMany({ where, orderBy: [sortFor(req.query.sort), { nama: 'asc' }], skip, take: limit }),
    prisma.hallOfFame.count({ where }),
  ]);
  res.json({ data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}));

hallOfFameRouter.get('/:slug', optionalAuth, asyncHandler(async (req, res) => {
  const where = req.isAdmin ? { slug: req.params.slug } : { slug: req.params.slug, status: 'published' };
  const data = await prisma.hallOfFame.findFirst({ where });
  if (!data) throw notFound();
  res.json({ data });
}));

hallOfFameRouter.use(requireAuth, requireAdmin);
hallOfFameRouter.post('/', asyncHandler(async (req, res) => {
  const data = normalizeHallOfFame(hallOfFameSchema.parse(req.body));
  await assertOrderAvailable(data.urutan);
  res.status(201).json({ data: await prisma.hallOfFame.create({ data }) });
}));

// PATCH memuat data lama, menggabungkan dengan perubahan, lalu memvalidasi
// ulang satu payload utuh. Ini mencegah field dari jenis profil sebelumnya
// ikut tersimpan saat admin berganti pelajar <-> alumni.
hallOfFameRouter.patch('/:id', asyncHandler(async (req, res) => {
  const existing = await prisma.hallOfFame.findUnique({ where: { id: req.params.id } });
  if (!existing) throw notFound();
  const current = Object.fromEntries(
    Object.keys(hallOfFameSchema.shape).filter((key) => existing[key] !== undefined).map((key) => [key, existing[key]]),
  );
  // Saat berganti jenis profil, mulai dari data lama yang sudah dinormalisasi
  // agar default enum Prisma tidak memaksa validasi jenis lama.
  const currentNormalized = normalizeHallOfFame(current);
  const data = normalizeHallOfFame(hallOfFameSchema.parse({ ...currentNormalized, ...req.body }));
  await assertOrderAvailable(data.urutan, req.params.id);
  res.json({ data: await prisma.hallOfFame.update({ where: { id: req.params.id }, data }) });
}));

hallOfFameRouter.delete('/:id', asyncHandler(async (req, res) => {
  await prisma.hallOfFame.delete({ where: { id: req.params.id } });
  res.status(204).end();
}));