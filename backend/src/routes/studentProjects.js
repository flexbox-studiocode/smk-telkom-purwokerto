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
// terbaca sebagai anggota (bukan string koma). Kolom legacy tetap ikut disimpan
// di record proyek agar program keahlian proyek tidak hilang saat edit.
function toProjectData(input) {
  const { images, members, ...data } = input;
  let memberRows = members;
  if ((memberRows === undefined || memberRows.length === 0) && data.namaSiswa?.trim()) {
    memberRows = [{ nama: data.namaSiswa.trim(), kelas: data.kelas ?? null, programKeahlian: data.programKeahlian ?? null, urutan: 0 }];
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
// Payload parsial digabung dengan data tersimpan lebih dulu sehingga PATCH yang
// hanya mengubah satu field (mis. thumbnail) tidak mengosongkan gambar, anggota,
// atau galeri lain.
studentProjectsRouter.patch('/:id', asyncHandler(async (req, res) => {
  const existing = await prisma.studentProject.findUnique({ where: { id: req.params.id }, include });
  if (!existing) throw notFound();
  const current = Object.fromEntries(
    Object.keys(studentProjectSchema.shape)
      .filter((key) => existing[key] !== undefined)
      .map((key) => {
        if (key === 'images') {
          return [key, existing.images.map(({ imageUrl, altText, urutan }) => ({ imageUrl, altText, urutan }))];
        }
        if (key === 'members') {
          return [key, existing.members.map(({ nama, kelas, programKeahlian, urutan }) => ({ nama, kelas, programKeahlian, urutan }))];
        }
        return [key, existing[key]];
      }),
  );
  const input = studentProjectSchema.parse({ ...current, ...req.body });
  const { data, images, members } = toProjectData(input);
  const hasMembers = members !== undefined;
  const updated = await prisma.$transaction(async (tx) => {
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