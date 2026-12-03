// Sumber tunggal konteks halaman asal untuk navigasi Hall of Fame.
// Kartu publik mengirim `state.from` berupa pathname internal yang sudah
// diizinkan; halaman detail membacanya kembali lewat location.state?.from.
//
// Hanya rute internal yang dikenal yang boleh menjadi tujuan kembali. Nilai
// lain (URL eksternal, protocol-relative `//evil.com`, path sembarang) dibuang
// agar tombol kembali tidak pernah mengarah ke tempat yang salah.
export const HALL_OF_FAME_ORIGINS = {
  '/': { path: '/', label: 'Kembali ke Beranda', breadcrumb: 'Beranda' },
  '/prestasi': { path: '/prestasi', label: 'Kembali ke Prestasi', breadcrumb: 'Prestasi' },
};

export const DEFAULT_ORIGIN = '/';

// Mengembalikan pathname asal yang valid, atau null bila tidak dapat dipercaya.
export function sanitizeOrigin(value) {
  if (typeof value !== 'string') return null;
  if (value.includes('\\') || value.startsWith('//')) return null;
  if (!value.startsWith('/')) return null;
  const [pathname] = value.split(/[?#]/, 1);
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return HALL_OF_FAME_ORIGINS[normalized] ? normalized : null;
}

// Konteks navigasi yang aman untuk sebuah kartu: { from } atau undefined.
export function hallOfFameLinkState(origin) {
  const from = sanitizeOrigin(origin);
  return from ? { from } : undefined;
}

// Resolusi konteks halaman detail: state valid -> rute yang diizinkan -> default.
export function resolveHallOfFameOrigin(rawFrom) {
  const from = sanitizeOrigin(rawFrom) || DEFAULT_ORIGIN;
  return HALL_OF_FAME_ORIGINS[from];
}
