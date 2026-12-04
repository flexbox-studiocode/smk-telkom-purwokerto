import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';

export const UPLOAD_ROOT = path.resolve(env.UPLOAD_ROOT || 'uploads');

const configuredMediaBaseUrl = (env.MEDIA_BASE_URL || env.PUBLIC_STORAGE_URL || '').replace(/\/$/, '');

// Origin publik tepercaya untuk media. Urutan prioritas:
//  1. MEDIA_BASE_URL / PUBLIC_STORAGE_URL (konfigurasi deployment).
//  2. Origin request yang lolos validasi terhadap allowlist host.
//
// `localhost`/`127.0.0.1` TIDAK pernah dipakai sebagai basis URL media yang
// disimpan ke database pada production: URL tersebut mustahil diakses
// pengunjung situs yang sudah di-deploy.
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);

// Allowlist host untuk fallback origin request. Nilai Host header yang tidak
// ada di daftar ini tidak boleh dipakai menulis URL media ke database (host
// header injection). Sumber: konfigurasi deployment + MEDIA_ALLOWED_HOSTS.
function allowedMediaHosts() {
  const hosts = new Set();
  const candidates = [env.MEDIA_BASE_URL, env.PUBLIC_STORAGE_URL, env.PUBLIC_URL];
  for (const value of candidates) {
    if (!value) continue;
    try {
      hosts.add(new URL(value).host.toLowerCase());
    } catch { /* konfigurasi tidak valid diabaikan; divalidasi oleh zod. */ }
  }
  for (const value of String(env.MEDIA_ALLOWED_HOSTS || '').split(',')) {
    const host = value.trim().toLowerCase();
    if (host) hosts.add(host);
  }
  return hosts;
}

// Basis URL yang aman untuk disimpan permanen di database.
export function isUsableMediaBaseUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(String(value));
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    if (parsed.username || parsed.password) return false;
    if (LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) return false;
    return true;
  } catch {
    return false;
  }
}

// Membangun URL publik media dari origin request. Host harus ada di allowlist
// dan bukan alamat loopback; bila tidak valid, `null` dikembalikan agar
// pemanggil memakai konfigurasi statis (dan tetap gagal jelas bila tidak ada).
export function mediaBaseUrlFromRequest(req) {
  if (!req) return null;
  const host = req.get?.('host');
  if (!host) return null;
  const hostname = host.replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  if (LOOPBACK_HOSTS.has(hostname)) return null;
  const allowed = allowedMediaHosts();
  if (!allowed.has(host.toLowerCase())) return null;
  const protocol = req.protocol === 'https' ? 'https' : 'http';
  return `${protocol}://${host}`;
}

// Membersihkan satu segmen path. Menolak "." / ".." dan null byte agar tidak
// bisa keluar dari UPLOAD_ROOT (path traversal), meskipun key berasal dari
// sumber eksternal (mis. ETL yang mengurai URL Supabase Storage).
function safeSegment(segment) {
  const cleaned = String(segment).replace(/[^a-zA-Z0-9_.-]/g, '_');
  if (cleaned === '' || cleaned === '.' || cleaned === '..' || cleaned.includes('\0')) {
    throw new Error(`Segmen path tidak aman: ${segment}`);
  }
  return cleaned;
}

// Key boleh bersarang ("berita/foto.webp") namun setiap segmen divalidasi.
// Hasil akhir diverifikasi tetap berada di dalam UPLOAD_ROOT.
function localPath(bucket, key) {
  const parts = [bucket, ...String(key).split(/[\\/]+/)].filter((p) => p !== '' && p !== '.');
  const resolved = path.join(UPLOAD_ROOT, ...parts.map(safeSegment));
  const rootWithSep = UPLOAD_ROOT.endsWith(path.sep) ? UPLOAD_ROOT : UPLOAD_ROOT + path.sep;
  if (resolved !== UPLOAD_ROOT && !resolved.startsWith(rootWithSep)) {
    throw new Error(`Path keluar dari UPLOAD_ROOT: ${key}`);
  }
  return resolved;
}

// Fallback development: diizinkan hanya saat NODE_ENV bukan production, agar
// pengembang lokal tetap bisa upload tanpa konfigurasi tambahan.
const devFallbackBaseUrl = env.NODE_ENV === 'production' ? '' : `http://localhost:${env.PORT}`;

function resolveBaseUrl(baseUrl) {
  if (isUsableMediaBaseUrl(baseUrl)) return String(baseUrl).replace(/\/$/, '');
  if (configuredMediaBaseUrl && isUsableMediaBaseUrl(configuredMediaBaseUrl)) return configuredMediaBaseUrl;
  return devFallbackBaseUrl;
}

export const storage = {
  // `baseUrl` opsional: route unggahan mengirim origin publik (dari request
  // yang tervalidasi) atau konfigurasi deployment. URL loopback tidak pernah
  // dipakai pada production karena akan tersimpan permanen ke database dan
  // tampil sebagai gambar rusak di halaman publik.
  async put(bucket, key, buffer, baseUrl) {
    const filePath = localPath(bucket, key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer, { mode: 0o640 });
    const base = resolveBaseUrl(baseUrl);
    if (!base) {
      throw new Error('Base URL media belum dikonfigurasi. Set MEDIA_BASE_URL atau PUBLIC_STORAGE_URL pada environment deployment.');
    }
    return `${base}/uploads/${bucket}/${String(key).split('/').map(encodeURIComponent).join('/')}`;
  },
  async get(bucket, key) {
    return fs.readFile(localPath(bucket, key));
  },
  // Private NEXA files live outside UPLOAD_ROOT, which app serves publicly.
  // Override with a mounted private volume in production.
  async putPrivate(bucket, key, buffer) {
    const root = path.resolve(process.env.NEXA_PRIVATE_STORAGE_ROOT || path.join(UPLOAD_ROOT, '..', 'private-storage'));
    const parts = [bucket, ...String(key).split(/[\\/]+/)].filter((part) => part !== '' && part !== '.').map(safeSegment);
    const filePath = path.join(root, ...parts);
    if (!filePath.startsWith(root + path.sep)) throw new Error('Private storage path is invalid.');
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer, { mode: 0o600, flag: 'wx' });
    return key;
  },
  async getPrivate(bucket, key) {
    const root = path.resolve(process.env.NEXA_PRIVATE_STORAGE_ROOT || path.join(UPLOAD_ROOT, '..', 'private-storage'));
    const parts = [bucket, ...String(key).split(/[\\/]+/)].filter((part) => part !== '' && part !== '.').map(safeSegment);
    const filePath = path.join(root, ...parts);
    if (!filePath.startsWith(root + path.sep)) throw new Error('Private storage path is invalid.');
    return fs.readFile(filePath);
  },
  async deletePrivate(bucket, key) {
    const root = path.resolve(process.env.NEXA_PRIVATE_STORAGE_ROOT || path.join(UPLOAD_ROOT, '..', 'private-storage'));
    const parts = [bucket, ...String(key).split(/[\\/]+/)].filter((part) => part !== '' && part !== '.').map(safeSegment);
    const filePath = path.join(root, ...parts);
    if (!filePath.startsWith(root + path.sep)) throw new Error('Private storage path is invalid.');
    try { await fs.unlink(filePath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  },
  async delete(bucket, key) {
    try {
      await fs.unlink(localPath(bucket, key));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  },
  async exists(bucket, key) {
    try {
      await fs.access(localPath(bucket, key));
      return true;
    } catch {
      return false;
    }
  },
  // Diekspor agar dapat diuji tanpa menulis file.
  localPath,
  configuredMediaBaseUrl,
  isUsableMediaBaseUrl,
  mediaBaseUrlFromRequest,
};