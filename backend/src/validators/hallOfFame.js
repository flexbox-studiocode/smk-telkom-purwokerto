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
// `TKJ` adalah label lama; `TKJT` adalah label baru. Data lama tetap diterima
// tetapi dinormalkan agar badge/filter/export konsisten.
const programText = (max = 120) => optionalText(max).transform((value) => {
  if (value === undefined || value === null) return value;
  return String(value).trim().toUpperCase() === 'TKJ' ? 'TKJT' : value;
});
const slug = z.string().trim().min(1).max(255).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung.');
const PROFILE_TYPES = ['pelajar', 'alumni'];

export const hallOfFameSchema = z.object({
  nama: z.string().trim().min(1).max(180),
  slug,
  jenisProfil: z.enum(PROFILE_TYPES).default('alumni'),
  fotoUrl: httpUrl,
  kelas: optionalText(60),
  prestasi: optionalText(10000),
  aktivitasSekarang: optionalText(255),
  tahunLulus: z.coerce.number().int().min(1950).max(2100).nullable().optional(),
  programKeahlian: programText(120),
  jabatanSekarang: optionalText(180),
  namaInstansi: optionalText(180),
  logoInstansiUrl: httpUrl,
  deskripsi: optionalText(10000),
  linkedinUrl: httpUrl,
  urutan: z.coerce.number().int().min(0).max(100000).default(0),
  status: z.enum(['draft', 'published']).default('draft'),
}).strict().superRefine((value, ctx) => {
  // Pelajar yang masih aktif wajib punya kelas & program keahlian; tahun lulus
  // milik alumni. Pesan memakai path yang sama dengan field form agar bisa
  // ditampilkan langsung.
  if (value.jenisProfil === 'pelajar') {
    if (!value.programKeahlian) {
      ctx.addIssue({ code: 'custom', path: ['programKeahlian'], message: 'Program keahlian wajib diisi untuk pelajar.' });
    }
    if (!value.kelas) {
      ctx.addIssue({ code: 'custom', path: ['kelas'], message: 'Kelas wajib diisi untuk pelajar.' });
    }
  }
  if (value.jenisProfil === 'alumni' && (value.tahunLulus === null || value.tahunLulus === undefined)) {
    ctx.addIssue({ code: 'custom', path: ['tahunLulus'], message: 'Tahun lulus wajib diisi untuk alumni.' });
  }
});

// Menormalkan field yang tidak relevan untuk jenis profil terpilih agar data
// lama tidak terbawa saat admin berganti jenis profil.
export function normalizeHallOfFame(input) {
  const data = { ...input };
  if (data.jenisProfil === 'pelajar') {
    data.tahunLulus = null;
    data.jabatanSekarang = null;
    data.linkedinUrl = null;
  } else {
    data.kelas = null;
    data.prestasi = null;
    data.aktivitasSekarang = null;
  }
  return data;
}