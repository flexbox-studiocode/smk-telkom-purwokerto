import { UAParser } from 'ua-parser-js';

const MAX_USER_AGENT_LENGTH = 512;

const knownOs = new Map([
  ['Windows', 'Windows'],
  ['macOS', 'macOS'],
  ['Mac OS', 'macOS'],
  ['Linux', 'Linux'],
  ['Android', 'Android'],
  ['iOS', 'iOS'],
]);

function text(value, max) {
  const normalized = typeof value === 'string' ? value.trim() : '';
  return normalized ? normalized.slice(0, max) : null;
}

function deviceType(result) {
  const type = String(result.device.type || '').toLowerCase();
  if (type === 'mobile') return 'mobile';
  if (type === 'tablet') return 'tablet';
  if (type) return 'unknown';
  // UAParser leaves desktop device type empty. Android/iOS are explicitly
  // mobile/tablet in normal browser UAs; unknown clients stay unknown.
  return result.os.name ? 'desktop' : 'unknown';
}

function version(source) {
  const value = [source.major, source.minor, source.patch].filter(Boolean).join('.');
  return value || text(source.version, 40);
}

// ua-parser-js menambahkan awalan "Mobile " untuk varian seluler
// ("Mobile Chrome", "Mobile Safari"). Nama browser yang ditampilkan cukup
// nama produknya.
function browserName(source) {
  const name = text(source.name, 80);
  return name ? name.replace(/^Mobile\s+/, '') : 'Browser tidak dikenal';
}

function fallbackDeviceName(type, operatingSystem, model) {
  if (model) return model;
  const label = operatingSystem === 'Unknown' ? '' : `${operatingSystem} `;
  if (type === 'desktop') return `${label}Desktop`.trim();
  if (type === 'mobile') return `${label}Mobile`.trim();
  if (type === 'tablet') return `${label}Tablet`.trim();
  return 'Perangkat tidak dikenal';
}

/**
 * Metadata observasional dari header request. Informasi ini bisa dipalsukan dan
 * tidak pernah dipakai sebagai faktor autentikasi atau identitas pasti perangkat.
 */
export function parseLoginMetadata(userAgent) {
  const rawUserAgent = text(userAgent, MAX_USER_AGENT_LENGTH);
  const result = new UAParser(rawUserAgent || '').getResult();
  const type = deviceType(result);
  const operatingSystem = knownOs.get(result.os.name) || 'Unknown';
  const model = text(result.device.model, 120);
  const browser = browserName(result.browser);

  return {
    deviceType: type,
    deviceName: fallbackDeviceName(type, operatingSystem, model).slice(0, 120),
    browser,
    browserVersion: version(result.browser),
    operatingSystem,
    osVersion: version(result.os),
    userAgent: rawUserAgent,
  };
}

// `req.ip` sudah menerapkan trust proxy Express. Jangan membaca X-Forwarded-For
// langsung di sini: header itu hanya aman setelah rantai proxy tepercaya selesai.
export function requestIp(req) {
  const ip = text(req.ip, 45);
  return ip || null;
}
