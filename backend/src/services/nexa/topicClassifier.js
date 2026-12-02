// Klasifikasi lokal dan transparan. Tidak mengirim pertanyaan pengguna ke
// provider tambahan. `lainnya` berarti tak ada kecocokan deterministik, bukan
// klaim bahwa topik sudah dipahami model.
const TOPICS = [
  ['jurusan', /\b(jurusan|rpl|pplg|pg|pengembangan game|tkj|tjat|jaringan|telekomunikasi)\b/i],
  ['spmb', /\b(spmb|ppdb|pendaftaran|daftar|seleksi|syarat masuk|biaya masuk)\b/i],
  ['prestasi', /\b(prestasi|juara|lomba|kompetisi|medali)\b/i],
  ['fasilitas', /\b(fasilitas|laboratorium|lab\b|perpustakaan|asrama|ruang kelas)\b/i],
  ['beasiswa', /\b(beasiswa|keringanan biaya|bantuan biaya)\b/i],
  ['ekstrakurikuler', /\b(ekstrakurikuler|ekskul|organisasi|osis|robotik|futsal)\b/i],
  ['informasi_umum', /\b(alamat|kontak|telepon|email|sejarah|profil|lokasi|jam)\b/i],
];

export function classifyNexaTopic(text) {
  const value = String(text ?? '').slice(0, 4000);
  return TOPICS.find(([, pattern]) => pattern.test(value))?.[0] ?? 'lainnya';
}

export const NEXA_TOPICS = Object.freeze([...TOPICS.map(([id]) => id), 'lainnya']);
