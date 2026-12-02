import { z } from 'zod';

const httpUrl = z.string().trim().max(2048).refine((value) => {
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}, 'Gunakan URL HTTP/HTTPS yang valid.').nullable().optional();
const optionalText = (max) => z.string().trim().max(max).nullable().optional();
// Program keahlian memakai label baru `TKJT`. Nilai lama `TKJ` dinormalkan agar
// data/klien lama tetap kompatibel tanpa mengubah arti programnya.
const normalizeProgram = (value) => {
  if (value === undefined || value === null) return value;
  const text = String(value).trim();
  return text.toUpperCase() === 'TKJ' ? 'TKJT' : text;
};
const programText = (max = 120) => optionalText(max).transform((value) => normalizeProgram(value));
const slug = z.string().trim().min(1).max(255).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung.');
const imageSchema = z.object({
  imageUrl: z.string().trim().url().max(2048).refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), 'URL gambar harus HTTP/HTTPS.'),
  altText: optionalText(255),
  urutan: z.coerce.number().int().min(0).max(100000).default(0),
}).strict();

export const studentProjectMemberSchema = z.object({
  nama: z.string().trim().min(1, 'Nama anggota wajib diisi.').max(180),
  kelas: optionalText(60),
  programKeahlian: programText(120),
  urutan: z.coerce.number().int().min(0).max(100000).default(0),
}).strict();

export const studentProjectSchema = z.object({
  judul: z.string().trim().min(1).max(255),
  slug,
  thumbnailUrl: httpUrl,
  gambarUtamaUrl: httpUrl,
  ringkasan: optionalText(10000),
  deskripsi: z.string().trim().min(1).max(100000),
  // Kolom legacy tetap diterima untuk kompatibilitas data/migrasi, tetapi form
  // dan API baru memakai `members`.
  namaSiswa: optionalText(180),
  namaTim: optionalText(180),
  kelas: optionalText(60),
  programKeahlian: programText(120),
  kategori: optionalText(120),
  teknologi: optionalText(5000),
  demoUrl: httpUrl,
  repositoryUrl: httpUrl,
  tanggal: z.coerce.date().nullable().optional(),
  urutan: z.coerce.number().int().min(0).max(100000).default(0),
  status: z.enum(['draft', 'published']).default('draft'),
  images: z.array(imageSchema).max(30).default([]),
  members: z.array(studentProjectMemberSchema).max(100).default([]),
}).strict();