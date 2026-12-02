# Navigasi Konten Sekolah

## Susunan menu admin

- Dashboard
- Muat Konten
  - Import & Adaptasi WordPress — `/dashboard/wordpress/import`
  - Pustaka Konten WordPress — `/dashboard/wordpress/library`
  - Audit Konten — `/dashboard/wordpress/audit`
- Konten Sekolah
  - Prestasi — `/dashboard/prestasi`
  - Berita — `/dashboard/berita`
  - Pengumuman — `/dashboard/pengumuman`
  - BKK — `/dashboard/bkk`
  - Calendar of Events — `/dashboard/kalender`
  - Export Konten — `/dashboard/export-konten`
- Manajemen SPMB dan Informasi SPMB tetap dikendalikan feature flag existing.
- Prestasi kini menjadi submenu pertama Konten Sekolah (bukan menu utama terpisah).
- Data Pengguna NEXA dan Pengaturan AI tetap tersedia.
- Riwayat Login tetap item paling bawah.

Grup memakai komponen `MenuGroup` existing. Rute submenu mempertahankan active state dan callback penutupan sidebar mobile existing. Fitur export muncul dalam grup Konten Sekolah.

Urutan enam submenu Konten Sekolah **wajib**: Prestasi, Berita, Pengumuman, BKK, Calendar of Events, Export Konten. Tidak diurutkan alfabet.

### Riwayat struktur

- Commit `0daa825`: grup `Konten Sekolah` dibentuk (BKK, Berita, Pengumuman, Calendar of Events, Export Konten); Prestasi masih menu utama terpisah.
- Commit selanjutnya (`refactor(admin): move achievements into school content menu`): Prestasi dipindah masuk `Konten Sekolah` sebagai submenu pertama dan urutan submenu difinalkan. SHA dicatat di laporan akhir.

## Verifikasi

- ESLint untuk `dummyData.js` dan `DashboardSidebar.jsx` lulus.
- Vite build lulus; warning ukuran chunk besar tetap muncul.
- `uji-spmb-feature-flag.mjs` lulus.
- `uji-ai-settings.mjs` lulus.
- `uji-bahasa.mjs` gagal pada assertion existing `Staff &amp; Admin Access` di footer, bukan perubahan navigasi.

Commit SHA dicatat setelah tiap milestone.
