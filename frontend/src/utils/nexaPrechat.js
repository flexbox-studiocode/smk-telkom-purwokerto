// Aturan form pra-chat NEXA. Salinan klien dari backend/src/modules/stela/prechat.mjs;
// server tetap sumber kebenaran, ini hanya untuk umpan balik cepat.
export const USIA_MIN = 5;
export const USIA_MAKS = 100;
export const KATEGORI = ['sekolah', 'instansi'];

const POLA_NAMA = /^[\p{L}\p{M}][\p{L}\p{M} .,'’-]*$/u;
const POLA_TELEPON = /^(?:\+62|62|0)[1-9]\d{7,12}$/;

// Nomor tetap string: mengubahnya ke angka akan membuang nol di depan.
export const telepon = (raw) => String(raw ?? '').replace(/[\s\-().]/g, '');

export const usiaValid = (raw) => {
  const teks = String(raw ?? '').trim();
  return /^\d{1,3}$/.test(teks) && Number(teks) >= USIA_MIN && Number(teks) <= USIA_MAKS;
};

// Mengembalikan { field: 'teks galat berbahasa Indonesia' } (diterjemahkan oleh pemanggil).
export function validasiPrechat({ nama, telepon: hp, usia, kategori }) {
  const galat = {};
  const namaBersih = nama.trim();
  if (!namaBersih) galat.nama = 'Nama lengkap wajib diisi.';
  else if (namaBersih.length < 2) galat.nama = 'Nama minimal 2 karakter.';
  else if (!POLA_NAMA.test(namaBersih)) galat.nama = 'Nama hanya boleh berisi huruf, spasi, dan tanda baca nama (. , \' -).';

  if (!hp.trim()) galat.telepon = 'Nomor HP wajib diisi.';
  else if (!POLA_TELEPON.test(telepon(hp))) galat.telepon = 'Nomor HP tidak valid. Contoh: 081234567890 atau +6281234567890.';

  if (!String(usia).trim()) galat.usia = 'Usia wajib diisi.';
  else if (!usiaValid(usia)) galat.usia = 'Usia harus berupa bilangan bulat antara 5 dan 100.';
  // Kategori baru ditampilkan setelah usia valid, jadi baru ditagih saat itu.
  else if (!KATEGORI.includes(kategori)) galat.kategori = 'Pilih salah satu kategori.';
  return galat;
}

// Kunci idempoten untuk satu percobaan pendaftaran. WAJIB acak per pemuatan
// halaman: `useId` React bersifat deterministik (mis. selalu `_r_1_`), sehingga
// semua pengunjung akan memakai kunci yang sama dan hanya pendaftar pertama yang
// berhasil — sisanya ditolak 409 (idempotency_conflict). Kunci harus stabil
// antar-render/retry dalam satu pemuatan halaman agar request ulang karena
// jaringan tidak membuat profil ganda.
export const buatKunciIdempotensi = () => {
  const acak = globalThis.crypto?.randomUUID?.()
    ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `prechat-${acak}`;
};

// Pesan galat umum untuk kegagalan pembuatan sesi (bukan galat per bidang).
// Murni dan tanpa efek samping supaya bisa diuji lewat `npm run nexa:prechat`.
// `error` adalah ApiError dari apiClient (punya `status` dan `code`).
export const PESAN_UMUM_DEFAULT = 'Gagal memulai chat. Silakan coba lagi.';
export function pesanGalatPrechat(error) {
  if (!error) return PESAN_UMUM_DEFAULT;
  const { status, code } = error;
  if (code === 'network_error' || status === 0) return 'Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.';
  if (status === 429) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  if (code === 'idempotency_conflict' || status === 409) return 'Data pendaftaran sudah terpakai. Muat ulang halaman lalu coba lagi.';
  if (status === 401 || status === 403) return 'Sesi tidak valid. Muat ulang halaman lalu coba lagi.';
  if (status === 422 || status === 400 || code === 'validation_error') return 'Periksa kembali isian Anda.';
  if (typeof status === 'number' && status >= 500) return 'Server sedang bermasalah. Coba lagi beberapa saat lagi.';
  return PESAN_UMUM_DEFAULT;
}
