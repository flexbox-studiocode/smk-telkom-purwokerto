# Navigasi Konten Sekolah

## Susunan menu admin

- Dashboard
- Muat Konten
  - Import & Adaptasi WordPress — `/dashboard/wordpress/import`
  - Pustaka Konten WordPress — `/dashboard/wordpress/library`
  - Audit Konten — `/dashboard/wordpress/audit`
- Konten Sekolah
  - BKK — `/dashboard/bkk`
  - Berita — `/dashboard/berita`
  - Pengumuman — `/dashboard/pengumuman`
  - Calendar of Events — `/dashboard/kalender`
  - Export Konten — `/dashboard/export-konten`
- Manajemen SPMB dan Informasi SPMB tetap dikendalikan feature flag existing.
- Prestasi tetap menu mandiri.
- Data Pengguna NEXA dan Pengaturan AI tetap tersedia.
- Riwayat Login tetap item paling bawah.

Grup memakai komponen `MenuGroup` existing. Rute submenu mempertahankan active state dan callback penutupan sidebar mobile existing. Fitur export muncul dalam grup Konten Sekolah.

## Verifikasi

- ESLint untuk `dummyData.js` dan `DashboardSidebar.jsx` lulus.
- Vite build lulus; warning ukuran chunk besar tetap muncul.
- `uji-spmb-feature-flag.mjs` lulus.
- `uji-ai-settings.mjs` lulus.
- `uji-bahasa.mjs` gagal pada assertion existing `Staff &amp; Admin Access` di footer, bukan perubahan navigasi.

Commit SHA dicatat setelah tiap milestone.
