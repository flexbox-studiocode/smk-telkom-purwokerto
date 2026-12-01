import net from 'node:net';
import { UAParser } from 'ua-parser-js';

const MAX_USER_AGENT_LENGTH = 512;

// Nilai OS yang dikenal, dipetakan ke label yang ditampilkan. Nama yang tidak
// ada di sini tetap "Tidak diketahui" — tidak pernah ditebak dari tipe perangkat.
const OS_LABELS = new Map([
  ['windows', 'Windows'],
  ['macos', 'macOS'],
  ['mac os', 'macOS'],
  ['mac os x', 'macOS'],
  ['linux', 'Linux'],
  ['ubuntu', 'Ubuntu'],
  ['debian', 'Debian'],
  ['android', 'Android'],
  ['ios', 'iOS'],
  ['ipados', 'iPadOS'],
  ['chrome os', 'ChromeOS'],
  ['chromium os', 'ChromeOS'],
]);

// Hanya OS ini yang secara wajar dianggap desktop bila User-Agent tidak
// menyebut tipe perangkat. Mobile/tablet ditangani dari field device.type.
const DESKTOP_OS = new Set(['Windows', 'macOS', 'Linux', 'Ubuntu', 'Debian', 'ChromeOS']);

// Varian nama browser yang dikembalikan ua-parser-js disatukan ke nama produk.
const BROWSER_LABELS = new Map([
  ['chrome mobile', 'Chrome'],
  ['mobile chrome', 'Chrome'],
  ['safari mobile', 'Safari'],
  ['mobile safari', 'Safari'],
  ['opera mini', 'Opera'],
  ['opera mobi', 'Opera'],
  ['opera touch', 'Opera'],
  ['edge', 'Edge'],
  ['microsoft edge', 'Edge'],
  ['firefox mobile', 'Firefox'],
  ['mobile firefox', 'Firefox'],
  ['samsung internet', 'Samsung Internet'],
]);

const DEVICE_TYPE_LABEL = {
  desktop: 'Desktop',
  mobile: 'Mobile',
  tablet: 'Tablet',
};

export const UNKNOWN_DEVICE_NAME = 'Perangkat tidak dikenal';
export const UNKNOWN_BROWSER_NAME = 'Browser tidak dikenal';
export const UNKNOWN_OS_NAME = 'Tidak diketahui';

function text(value, max) {
  const normalized = typeof value === 'string' ? value.trim() : '';
  return normalized ? normalized.slice(0, max) : null;
}

function osLabel(name) {
  return OS_LABELS.get(String(name || '').toLowerCase()) || UNKNOWN_OS_NAME;
}

/**
 * iPad melaporkan "iOS" pada User-Agent lama, tetapi perangkat iPad menjalankan
 * iPadOS. Label ini hanya dipakai saat model benar-benar iPad.
 */
function resolveOperatingSystem(result, deviceModel) {
  const base = osLabel(result.os.name);
  if (base === 'iOS' && deviceModel === 'iPad') return 'iPadOS';
  return base;
}

function detectDeviceType(result, operatingSystem) {
  const type = String(result.device.type || '').toLowerCase();
  if (type === 'mobile') return 'mobile';
  if (type === 'tablet') return 'tablet';
  // Console/TV/wearable/embedded tidak termasuk kategori yang didukung; jangan
  // dipaksa menjadi desktop.
  if (type) return 'unknown';
  if (DESKTOP_OS.has(operatingSystem)) return 'desktop';
  // Android tanpa device.type hampir selalu ponsel. Tablet Android umumnya
  // membawa token "Tablet" sehingga sudah bernilai tablet di atas.
  if (operatingSystem === 'Android') return 'mobile';
  if (operatingSystem === 'iOS' || operatingSystem === 'iPadOS') return 'mobile';
  return 'unknown';
}

// Model yang dilaporkan parser dipakai apa adanya bila benar-benar informatif.
// Model generik (mis. "Macintosh") atau kode produksi (mis. "SM-A155F") diganti
// label vendor/tipe yang jujur, tanpa mengarang model fisik.
function resolveDeviceName({ type, operatingSystem, model, vendor }) {
  if (type === 'unknown') return UNKNOWN_DEVICE_NAME;
  const label = DEVICE_TYPE_LABEL[type] || '';
  if (!label) return UNKNOWN_DEVICE_NAME;

  if (model) {
    if (/ipad/i.test(model)) return 'iPad';
    if (/iphone/i.test(model)) return 'iPhone';
    if (/macintosh/i.test(model)) return operatingSystem === 'macOS' ? 'Mac Desktop' : `macOS ${label}`;
  }

  const vendorName = text(vendor, 40);
  if (vendorName) {
    const normalizedVendor = vendorName.charAt(0).toUpperCase() + vendorName.slice(1);
    // Contoh yang diminta: "Samsung Mobile" bila model Samsung tersedia.
    if (/^samsung$/i.test(normalizedVendor)) return `Samsung ${label}`;
  }

  // Model manusiawi seperti "Pixel 7" lebih informatif daripada label vendor.
  if (model && /\s/.test(model)) return model.slice(0, 120);

  if (vendorName) {
    const normalizedVendor = vendorName.charAt(0).toUpperCase() + vendorName.slice(1);
    return `${normalizedVendor} ${label}`.trim();
  }

  const osPart = operatingSystem === UNKNOWN_OS_NAME ? '' : operatingSystem;
  const fallback = `${osPart} ${label}`.trim();
  return fallback || UNKNOWN_DEVICE_NAME;
}

function browserName(source) {
  const raw = text(source?.name, 80);
  if (!raw) return UNKNOWN_BROWSER_NAME;
  const key = raw.toLowerCase();
  return BROWSER_LABELS.get(key) || raw.replace(/^Mobile\s+/, '');
}

function version(source) {
  if (!source) return null;
  const value = [source.major, source.minor, source.patch].filter(Boolean).join('.');
  return value || text(source.version, 40);
}

// Versi Windows di User-Agent ("Windows NT 10.0") sama untuk Windows 10 dan 11,
// jadi versi tidak ditampilkan agar tidak menebak. Versi OS lain ditampilkan
// hanya bila parser benar-benar menemukannya.
function resolveOsVersion(operatingSystem, source) {
  if (operatingSystem === 'Windows') return null;
  return version(source);
}

/**
 * Metadata observasional dari header request. Informasi ini bisa dipalsukan dan
 * tidak pernah dipakai sebagai faktor autentikasi atau identitas pasti perangkat.
 */
export function parseLoginMetadata(userAgent) {
  const rawUserAgent = text(userAgent, MAX_USER_AGENT_LENGTH);
  const result = new UAParser(rawUserAgent || '').getResult();
  const deviceModel = text(result.device.model, 120);
  const operatingSystem = resolveOperatingSystem(result, deviceModel);
  const type = detectDeviceType(result, operatingSystem);
  const vendor = text(result.device.vendor, 40);

  const metadata = {
    deviceType: type,
    deviceName: resolveDeviceName({ type, operatingSystem, model: deviceModel, vendor }).slice(0, 120),
    browser: browserName(result.browser),
    browserVersion: version(result.browser),
    operatingSystem,
    osVersion: resolveOsVersion(operatingSystem, result.os),
    userAgent: rawUserAgent,
  };

  // Diagnostik hanya saat development. Produksi tidak menulis User-Agent ke log.
  // Hanya User-Agent berpola browser nyata yang diperingatkan agar log test tidak berisik.
  if (process.env.NODE_ENV === 'development' && /^Mozilla\//.test(rawUserAgent || '') && type === 'unknown' && metadata.browser === UNKNOWN_BROWSER_NAME) {
    console.warn('[login-metadata] User-Agent browser tidak dikenali:', rawUserAgent.slice(0, 120), `(panjang ${rawUserAgent.length})`);
  }

  return metadata;
}

/**
 * Menormalkan IP hasil `req.ip` (sudah melewati trust proxy Express).
 * Tidak membaca header apa pun di sini: X-Forwarded-For hanya boleh diproses
 * Express berdasarkan daftar proxy tepercaya.
 *
 * - `::ffff:1.2.3.4` dan varian hex `::ffff:7f00:1` -> IPv4.
 * - `::1` dan `127.0.0.1` -> `127.0.0.1` (label Localhost dilakukan di UI).
 * - Nilai yang bukan IP valid -> null, tidak pernah dikarang.
 */
export function normalizeIpAddress(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return null;

  let candidate = raw;
  const zone = candidate.indexOf('%');
  if (zone !== -1) candidate = candidate.slice(0, zone);

  const mappedDecimal = candidate.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mappedDecimal) candidate = mappedDecimal[1];

  const mappedHex = candidate.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (mappedHex) {
    const high = Number.parseInt(mappedHex[1], 16);
    const low = Number.parseInt(mappedHex[2], 16);
    candidate = `${(high >> 8) & 255}.${high & 255}.${(low >> 8) & 255}.${low & 255}`;
  }

  if (candidate === '::1' || candidate === '0:0:0:0:0:0:0:1') candidate = '127.0.0.1';

  return net.isIP(candidate) ? candidate : null;
}

export function requestIp(req) {
  // `req.ip` sudah menerapkan trust proxy Express. Jangan membaca
  // X-Forwarded-For langsung di sini: header itu hanya aman setelah rantai
  // proxy tepercaya selesai.
  return normalizeIpAddress(req?.ip) ?? normalizeIpAddress(req?.socket?.remoteAddress);
}