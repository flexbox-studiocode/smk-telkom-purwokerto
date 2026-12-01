// Mock public API shared by the browser layout tests: realistic school content with deliberately
// awkward lengths (short, medium, long, unbroken) so layouts are never checked with ideal data only.
const day = offset => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
const title = {
  short: 'Libur Nasional',
  medium: 'Jadwal Penilaian Sumatif Akhir Semester Ganjil 2026/2027',
  long: 'Pengumuman Hasil Seleksi Administrasi dan Jadwal Tes Microteaching serta Tes Tertulis Calon Guru Produktif Pengembangan Gim dan Rekayasa Perangkat Lunak Tahun Pelajaran 2026/2027',
  unbroken: 'Pendaftaran_Ulang_Peserta_Didik_Baru_Gelombang_Kedua_2026 Telkom',
};
const summary = 'Assalamu’alaikum Wr.Wb. Yth. Bapak/Ibu Calon Guru Pengembangan Gim. Selamat, Anda dinyatakan lolos tahap administrasi. Tes Microteaching dan Tertulis dilaksanakan Rabu, 30 September 2026 pukul 08.00 WIB di Ruang A.2.7 SMK Telkom Purwokerto. Atas perhatian dan kerja samanya kami ucapkan terima kasih.';
const html = `<p>${summary}</p><h2>Persyaratan Peserta</h2><ul><li>Membawa kartu identitas asli</li><li>Hadir 30 menit sebelum tes dimulai</li></ul><table><tr><th>No</th><th>Nama Lengkap</th><th>Jenjang Pendidikan Terakhir</th></tr><tr><td>1</td><td>Muhammad Iqbal Sukma Aji</td><td>Magister Teknologi Informasi</td></tr></table><p>Informasi lengkap: https://www.smktelkom-pwt.sch.id/pengumuman/hasil-seleksi-administrasi-calon-guru-2026</p>`;
const kinds = Object.keys(title);
const rows = (prefix, extra) => kinds.flatMap((kind, index) => [0, 1].map(copy => ({
  id: `${prefix}-${kind}-${copy}`, slug: `${prefix}-${kind}-${copy}`, judul: title[kind], status: 'published',
  created_at: `${day(-index * 3 - copy)}T02:00:00Z`, updated_at: `${day(-index)}T02:00:00Z`, ...extra(kind, index, copy),
})));
const api = {
  pengumuman: rows('pengumuman', (kind, index, copy) => ({ ringkasan: kind === 'short' ? 'Sekolah libur.' : summary, konten: html, tanggal: `${day(index + copy ? -index - copy : 0)}T01:00:00Z`, kategori: kind === 'long' ? 'Penerimaan Guru dan Tenaga Kependidikan' : 'Pengumuman' })),
  berita: rows('berita', (kind) => ({ ringkasan: kind === 'short' ? 'Kegiatan sekolah.' : summary, konten: html, penulis: kind === 'long' ? 'Tim Humas dan Publikasi SMK Telkom Purwokerto' : 'Humas' })),
  prestasi: rows('prestasi', (kind, index) => ({ deskripsi: html, tingkat: ['Nasional', 'Internasional', 'Provinsi', 'Kabupaten/Kota'][index], kategori: kind === 'long' ? 'Lomba Kompetensi Siswa Bidang Teknologi Informasi' : 'Akademik', tanggal: day(-index * 20) })),
  bkk: rows('bkk', (kind, index) => ({ status: 'aktif', posisi: kind === 'long' ? 'Junior Full Stack Software Engineer untuk Tim Platform Digital dan Integrasi Sistem' : title[kind], perusahaan: kind === 'long' ? 'PT Telekomunikasi Indonesia International (Telin) Regional Jawa Tengah' : 'PT Telkom Indonesia', lokasi: kind === 'long' ? 'Kabupaten Banyumas, Jawa Tengah' : 'Purwokerto', tipe_pekerjaan: ['Full Time', 'Magang', 'Kontrak', 'Part Time'][index], deadline: day(10 + index), deskripsi: summary, link_pendaftaran: 'https://example.com/lowongan' })),
};
const categories = ['upacara-nasional', 'penilaian-siswa', 'libur-tahun-pelajaran', 'awal-pkl', 'hari-pertama-sekolah', 'hut-smk', 'libur-akhir-semester', 'perkiraan-kelulusan'];
const events = kinds.flatMap((kind, index) => [0, 1].map(copy => ({ id: `event-${kind}-${copy}`, judul: title[kind], ringkasan: summary, deskripsi: summary, kategori: categories[index * 2 + copy], tanggal_mulai: day(index * 2 + copy - 2), tanggal_selesai: day(index * 2 + copy + (kind === 'long' ? 3 : 0)), waktu_mulai: '07:30:00', waktu_selesai: '15:00:00', lokasi: kind === 'long' ? 'Aula Utama Gedung A Lantai 3 SMK Telkom Purwokerto' : 'Aula', penyelenggara: 'Kesiswaan', status: 'published' })));
const spmb = [
  ...['Gelombang 1', 'Gelombang 2 (Jalur Prestasi Akademik dan Non-Akademik)'].map((judul, index) => ({ id: `spmb-jadwal-${index}`, jenis: 'jadwal', judul, deskripsi: summary, urutan: index + 1, tanggal_mulai: day(-10 + index * 30), tanggal_selesai: day(20 + index * 30), tanggal_seleksi: day(25 + index * 30), tanggal_pengumuman: day(28 + index * 30), status: 'published', sumber_url: 'https://spmb.example.com' })),
  ...['Pendaftaran Akun', 'Verifikasi Berkas dan Wawancara Orang Tua/Wali Calon Peserta Didik', 'Tes Potensi', 'Pengumuman'].map((judul, index) => ({ id: `spmb-timeline-${index}`, jenis: 'timeline', judul, deskripsi: summary, urutan: index + 1, tanggal_mulai: day(index * 7), status: 'published', sumber_url: 'https://spmb.example.com' })),
  ...['Jalur Reguler', 'Jalur Prestasi Akademik, Non-Akademik, dan Hafalan Al-Qur’an', 'Jalur Afirmasi'].map((judul, index) => ({ id: `spmb-skema-${index}`, jenis: 'skema', judul, deskripsi: summary, urutan: index + 1, status: 'published', sumber_url: 'https://spmb.example.com' })),
];
const json = data => JSON.stringify(data);
export function respond(url) {
  const path = new URL(url).pathname.replace(/^\/api\//, '');
  const [resource, slug] = path.split('/');
  if (api[resource] && slug) {
    const row = api[resource].find(item => item.slug === decodeURIComponent(slug));
    return row ? [200, json({ data: row, canonicalSlug: row.slug })] : [404, json({ error: 'Not found' })];
  }
  if (api[resource]) return [200, json({ data: api[resource], pagination: { pages: 1 } })];
  if (path === 'events') return [200, json({ data: events, pagination: { pages: 1 } })];
  if (path === 'spmb') return [200, json({ data: spmb })];
  if (path === 'stats/spmb') return [200, json({ data: { total_pendaftar: 1284, kuota_tersedia: 432 } })];
  if (path === 'stats/visitors') return [200, json({ data: { today: 128, month: 4210, year: 51230 } })];
  if (path === 'settings') return [200, json({ data: { schoolName: 'SMK Telkom Purwokerto', academicYear: '2026/2027', spmbOpen: true, newsPageSize: 9, revision: 1, address: 'Jl. DI Panjaitan No.128, Karangreja, Purwokerto Kidul, Kec. Purwokerto Sel., Kabupaten Banyumas, Jawa Tengah 53147', phone: '(0281) 641629', email: 'info@smktelkom-pwt.sch.id' } })];
  if (path === 'config') return [200, json({ spmbInternalEnabled: false })];
  if (path === 'auth/me') return [401, json({ error: 'Unauthorized' })];
  if (path === 'auth/csrf') return [200, json({ csrfToken: 'qa' })];
  return [200, json({ data: null })];
}

