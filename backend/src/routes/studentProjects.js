import express from 'express';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth, optionalAuth } from '../middleware/auth.js';
import { asyncHandler, notFound, parsePagination } from '../utils/http.js';
import { studentProjectSchema } from '../validators/studentProject.js';

export const studentProjectsRouter = express.Router();
// Admin mount memakai router yang sama, tetapi daftar admin harus autentikasi dan
// boleh melihat draft. Middleware dijalankan hanya saat base URL admin.
studentProjectsRouter.use((req, res, next) => {
  if (req.baseUrl.startsWith('/api/admin/')) return requireAuth(req, res, () => requireAdmin(req, res, next));
  return next();
});
const include = {
  images: { orderBy: [{ urutan: 'asc' }, { createdAt: 'asc' }] },
  members: { orderBy: [{ urutan: 'asc' }, { createdAt: 'asc' }, { nama: 'asc' }] },
};
const publicWhere = { status: 'published' };
const baseWhere = (query, isAdmin) => ({
  ...(isAdmin ? (query.status && ['draft', 'published'].includes(query.status) ? { status: query.status } : {}) : publicWhere),
  ...(query.category ? { kategori: String(query.category).slice(0, 120) } : {}),
  ...(query.program ? { programKeahlian: String(query.program).slice(0, 120) } : {}),
  ...(typeof query.search === 'string' && query.search.trim() ? { OR: [
    { judul: { contains: query.search.trim().slice(0, 255) } },
    { ringkasan: { contains: query.search.trim().slice(0, 255) } },
    { kategori: { contains: query.search.trim().slice(0, 120) } },
  ] } : {}),
});
const orderBy = [{ urutan: 'asc' }, { tanggal: 'desc' }, { createdAt: 'desc' }];

// Memisahkan data proyek dari relasi anggota & galeri. Bila `members` kosong
// tetapi ada kolom legacy `namaSiswa`, dibuat satu anggota agar data lama tetap
// terbaca sebagai anggota (bukan string koma).
function toProjectData(input) {
  const { images, members, namaSiswa, kelas, programKeahlian, ...data } = input;
  let memberRows = members;
  if ((memberRows === undefined || memberRows.length === 0) && namaSiswa?.trim()) {
    memberRows = [{ nama: namaSiswa.trim(), kelas: kelas ?? null, programKeahlian: programKeahlian ?? null, urutan: 0 }];
  }
  return {
    data,
    images: images === undefined ? undefined : { create: images.map((image) => ({ imageUrl: image.imageUrl, altText: image.altText ?? null, urutan: image.urutan })) },
    members: memberRows === undefined ? undefined : { create: memberRows.map((member) => ({ nama: member.nama, kelas: member.kelas ?? null, programKeahlian: member.programKeahlian ?? null, urutan: member.urutan })) },
  };
}

studentProjectsRouter.get('/', optionalAuth, asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const where = baseWhere(req.query, req.isAdmin);
  const [data, total] = await prisma.$transaction([
    prisma.studentProject.findMany({ where, include, orderBy, skip, take: limit }),
    prisma.studentProject.count({ where }),
  ]);
  res.json({ data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}));
studentProjectsRouter.get('/:slug', optionalAuth, asyncHandler(async (req, res) => {
  const data = await prisma.studentProject.findFirst({ where: { slug: req.params.slug, ...(req.isAdmin ? {} : publicWhere) }, include });
  if (!data) throw notFound();
  res.json({ data });
}));

studentProjectsRouter.use(requireAuth, requireAdmin);
studentProjectsRouter.post('/', asyncHandler(async (req, res) => {
  const input = studentProjectSchema.parse(req.body);
  const { data, images, members } = toProjectData(input);
  res.status(201).json({ data: await prisma.studentProject.create({ data: { ...data, ...(images ? { images } : {}), ...(members ? { members } : {}) }, include }) });
}));

// Update proyek + anggota bersifat atomik: anggota lama diganti dengan kumpulan
// terbaru di dalam satu transaksi. Bila proses gagal, tidak ada separuh data.
studentProjectsRouter.patch('/:id', asyncHandler(async (req, res) => {
  const input = studentProjectSchema.parse(req.body);
  const { data, images, members } = toProjectData(input);
  const hasMembers = members !== undefined;
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.studentProject.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!existing) throw notFound();
    if (images !== undefined) {
      await tx.studentProjectImage.deleteMany({ where: { projectId: req.params.id } });
      data.images = images;
    }
    if (hasMembers) {
      await tx.studentProjectMember.deleteMany({ where: { projectId: req.params.id } });
      data.members = members;
    }
    return tx.studentProject.update({ where: { id: req.params.id }, data, include });
  });
  res.json({ data: updated });
}));
studentProjectsRouter.delete('/:id', asyncHandler(async (req, res) => {
  await prisma.studentProject.delete({ where: { id: req.params.id } });
  res.status(204).end();
}));