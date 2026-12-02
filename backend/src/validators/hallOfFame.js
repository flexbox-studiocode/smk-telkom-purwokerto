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
const slug = z.string().trim().min(1).max(255).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung.');

export const hallOfFameSchema = z.object({
  nama: z.string().trim().min(1).max(180),
  slug,
  fotoUrl: httpUrl,
  tahunLulus: z.coerce.number().int().min(1950).max(2100).nullable().optional(),
  programKeahlian: optionalText(120),
  jabatanSekarang: optionalText(180),
  namaInstansi: optionalText(180),
  logoInstansiUrl: httpUrl,
  deskripsi: optionalText(10000),
  linkedinUrl: httpUrl,
  urutan: z.coerce.number().int().min(0).max(100000).default(0),
  status: z.enum(['draft', 'published']).default('draft'),
}).strict();
