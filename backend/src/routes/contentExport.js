// Endpoint export konten CMS.
//
// Seluruh route dilindungi requireAuth + requireAdmin (dipasang di router), dan
// mutation memakai middleware CSRF global di app.js (header x-csrf-token).
// Payload divalidasi Zod dengan allowlist kategori/format/status; nama model,
// tabel, atau kolom tidak pernah diterima dari klien.
import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { asyncHandler } from '../utils/http.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import {
  EXPORT_FORMATS, EXPORT_STATUSES, buildContentExport, countContent,
} from '../services/contentExportService.js';
import { CATEGORY_KEYS } from '../services/contentExport/models.js';

export const contentExportRouter = express.Router();
contentExportRouter.use(requireAuth, requireAdmin);

// Export bisa berat (query penuh + serialisasi), jadi dibatasi per menit.
// Pada mode tes dinaikkan agar suite dapat memanggil endpoint berulang.
const MAX_EXPORT_REQUESTS_PER_MINUTE = 10;
const isTestMode = () => String(process.env.NODE_ENV || '').toLowerCase() === 'test'
  || String(process.env.CONTENT_EXPORT_TEST_MODE || '').toLowerCase() === 'true';
const exportLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: MAX_EXPORT_REQUESTS_PER_MINUTE,
  skip: () => isTestMode(),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak permintaan export. Coba lagi nanti.', code: 'rate_limited' },
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus berformat YYYY-MM-DD.');

const filtersShape = {
  status: z.enum(EXPORT_STATUSES).default('all'),
  dateFrom: isoDate.nullable().optional(),
  dateTo: isoDate.nullable().optional(),
};

const countsSchema = z.object({
  categories: z.array(z.enum(CATEGORY_KEYS)).max(CATEGORY_KEYS.length).optional(),
  ...filtersShape,
}).strict().refine((data) => {
  if (data.dateFrom && data.dateTo) return data.dateFrom <= data.dateTo;
  return true;
}, { message: 'Tanggal awal tidak boleh melebihi tanggal akhir.', path: ['dateFrom'] });

const exportSchema = z.object({
  categories: z.array(z.enum(CATEGORY_KEYS)).min(1, 'Pilih minimal satu kategori.').max(CATEGORY_KEYS.length),
  format: z.enum(EXPORT_FORMATS),
  ...filtersShape,
}).strict().refine((data) => {
  if (data.dateFrom && data.dateTo) return data.dateFrom <= data.dateTo;
  return true;
}, { message: 'Tanggal awal tidak boleh melebihi tanggal akhir.', path: ['dateFrom'] });

contentExportRouter.get('/counts', exportLimiter, asyncHandler(async (req, res) => {
  const query = countsSchema.parse({
    categories: req.query.categories
      ? String(req.query.categories).split(',').map((value) => value.trim()).filter(Boolean)
      : undefined,
    status: req.query.status,
    dateFrom: req.query.dateFrom || undefined,
    dateTo: req.query.dateTo || undefined,
  });
  const result = await countContent(
    { status: query.status, dateFrom: query.dateFrom, dateTo: query.dateTo },
    query.categories && query.categories.length ? query.categories : CATEGORY_KEYS,
  );
  res.json({ data: result });
}));

contentExportRouter.post('/', exportLimiter, asyncHandler(async (req, res) => {
  const input = exportSchema.parse(req.body);
  const { buffer, filename, contentType, total } = await buildContentExport(input);
  // Berkas berisi konten CMS: jangan pernah disimpan cache publik.
  res.set('Cache-Control', 'private, no-store, max-age=0');
  res.set('Pragma', 'no-cache');
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Type', contentType);
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.set('X-Export-Records', String(total));
  res.send(buffer);
}));
