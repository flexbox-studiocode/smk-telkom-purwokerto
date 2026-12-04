import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { env } from './config/env.js';
import { resolveTrustProxy } from './config/proxy.js';
import { createLogger, errorHandler, notFoundHandler } from './middleware/error.js';
import { requireCsrf, csrfToken } from './middleware/csrf.js';
import { blockSpmbMutations } from './middleware/spmbGate.js';
import { HttpError } from './utils/http.js';
import { authRouter } from './routes/auth.js';
import { prisma } from './db.js';
import { createContentRouter } from './routes/content.js';
import { adminRouter } from './routes/admin.js';
import { ppdbRouter } from './routes/ppdb.js';
import { eventsRouter } from './routes/events.js';
import { spmbRouter } from './routes/spmb.js';
import { settingsRouter } from './routes/settings.js';
import { statsRouter } from './routes/stats.js';
import { aiRouter } from './routes/ai.js';
import { uploadsRouter } from './routes/uploads.js';
import { UPLOAD_ROOT } from './utils/storage.js';
import { turnstileRouter } from './routes/turnstile.js';
import { configRouter } from './routes/config.js';
import { wordpressAdminRouter } from './routes/wordpress.js';
import { contentExportRouter } from './routes/contentExport.js';
import { hallOfFameRouter } from './routes/hallOfFame.js';
import { studentProjectsRouter } from './routes/studentProjects.js';
import { nexaKnowledgeRouter } from './routes/nexaKnowledge.js';

export const app = express();
app.disable('x-powered-by');
// Real visitor IP behind Cloudflare -> LiteSpeed; required for per-IP rate limits.
app.set('trust proxy', resolveTrustProxy(process.env.TRUST_PROXY));
// API JSON here is dynamic and partially session-dependent (admin vs guest).
// Disable automatic ETag validators so Express never answers API GETs with an
// empty 304, and let static upload routes keep their own cache validators.
app.set('etag', false);
app.use(helmet());
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store, max-age=0');
  res.set('Pragma', 'no-cache');
  next();
});
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
// Pengembangan lokal memakai satu IP loopback bersama, jadi bucket per-IP habis
// hanya karena dua dev server berjalan bersamaan dan dashboard admin membuat
// banyak request; hasilnya 429 di semua halaman admin ("gagal dimuat").
// Rate limit tetap aktif penuh pada production dan test.
const isDevelopment = env.NODE_ENV === 'development';
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isDevelopment ? 3000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
}));
app.use(createLogger());
const isSameOrigin = (req) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  const origin = req.get('origin');
  if (!origin) return true;
  const allowed = env.FRONTEND_URL.replace(/\/$/, '');
  return origin === allowed || origin === `${req.protocol}://${req.get('host')}`;
};
app.use((req, _res, next) => (isSameOrigin(req) ? next() : next(new HttpError(403, 'Origin tidak diizinkan.', 'origin_rejected'))));
app.use(requireCsrf);

app.get('/health', async (_req, res) => {
  const payload = { ok: true, service: 'smk-backend', uptime: Math.round(process.uptime()) };
  try {
    await prisma.$queryRaw`SELECT 1`;
    payload.database = 'up';
  } catch {
    payload.database = 'down';
    payload.ok = false;
  }
  res.status(payload.ok ? 200 : 503).json(payload);
});
app.get('/api/auth/csrf', csrfToken);
app.use('/api/config', configRouter);
app.use('/api/auth', authRouter);
app.use('/api/berita', createContentRouter('berita'));
app.use('/api/pengumuman', createContentRouter('pengumuman'));
app.use('/api/prestasi', createContentRouter('prestasi'));
app.use('/api/bkk', createContentRouter('bkk'));
app.use('/api/hall-of-fame', hallOfFameRouter);
app.use('/api/student-projects', studentProjectsRouter);
app.use('/api/admin/student-projects', studentProjectsRouter);
// SPMB internal: mutasi alur pendaftaran ditolak (503 SPMB_DISABLED) saat
// fitur nonaktif. Pembacaan historis tetap tersedia untuk admin berwenang.
app.use('/api/admin/ppdb', blockSpmbMutations);
app.use('/api/admin/wordpress', wordpressAdminRouter);
// Export konten CMS: allowlist kategori/format, hanya admin, tanpa cache publik.
app.use('/api/admin/content-export', contentExportRouter);
app.use('/api/admin/nexa-knowledge', nexaKnowledgeRouter);
app.use('/api/admin', adminRouter);
app.use('/api/ppdb', blockSpmbMutations, ppdbRouter);
app.use('/api/events', eventsRouter);
app.use('/api/spmb', blockSpmbMutations, spmbRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/stats', statsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/uploads/ppdb-documents', blockSpmbMutations);
app.use('/api/uploads', uploadsRouter);
app.use('/api/turnstile', turnstileRouter);
// Media publik hanya dibaca lewat route statis ini (tanpa login). Operasi tulis
// tetap hanya lewat /api/uploads/content yang mewajibkan admin. Jangan membuka
// folder upload lain (mis. ppdb-documents) karena berisi dokumen privat.
// CORP `cross-origin` wajib: frontend dan API dapat berbeda origin (subdomain),
// sedangkan default helmet `same-origin` memblokir <img> lintas origin.
app.use('/uploads/content-images', (_req, res, next) => {
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
}, express.static(path.join(UPLOAD_ROOT, 'content-images'), {
  maxAge: '7d',
  index: false,
  dotfiles: 'deny',
  redirect: false,
}));

app.use(notFoundHandler);
app.use(errorHandler);
