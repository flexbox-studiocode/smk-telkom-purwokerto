import express from 'express';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth, optionalAuth } from '../middleware/auth.js';
import { asyncHandler, notFound, parsePagination } from '../utils/http.js';
import { hallOfFameSchema } from '../validators/hallOfFame.js';

export const hallOfFameRouter = express.Router();

const listWhere = (query, isAdmin) => ({
  ...(isAdmin ? (query.status && ['draft', 'published'].includes(query.status) ? { status: query.status } : {}) : { status: 'published' }),
  ...(typeof query.search === 'string' && query.search.trim()
    ? { nama: { contains: query.search.trim().slice(0, 180) } }
    : {}),
});

hallOfFameRouter.get('/', optionalAuth, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const sort = req.query.sort === 'tahun' ? { tahunLulus: 'desc' } : { urutan: 'asc' };
  const where = listWhere(req.query, req.isAdmin);
  const [data, total] = await prisma.$transaction([
    prisma.hallOfFame.findMany({ where, orderBy: [sort, { nama: 'asc' }], skip, take: limit }),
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
  const data = hallOfFameSchema.parse(req.body);
  res.status(201).json({ data: await prisma.hallOfFame.create({ data }) });
}));
hallOfFameRouter.patch('/:id', asyncHandler(async (req, res) => {
  const data = hallOfFameSchema.partial().parse(req.body);
  res.json({ data: await prisma.hallOfFame.update({ where: { id: req.params.id }, data }) });
}));
hallOfFameRouter.delete('/:id', asyncHandler(async (req, res) => {
  await prisma.hallOfFame.delete({ where: { id: req.params.id } });
  res.status(204).end();
}));
