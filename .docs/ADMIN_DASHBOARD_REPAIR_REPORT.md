# Laporan Perbaikan Admin Dashboard — SMK Telkom Purwokerto

Tanggal: 2026-12-09
Branch: `main`
Commit dasar: `60c82c1`

Dokumen audit: `.docs/ADMIN_DASHBOARD_REPAIR_AUDIT.md`

---

## 1. Initial Audit

- Working tree bersih, `main` sama dengan `origin/main` saat mulai.
- `vite build` berhasil; seluruh chunk sembilan halaman terbentuk, jadi kegagalan bukan
  import path atau export yang hilang.
- Layar error "Halaman Gagal Dimuat" berasal dari `ErrorPage` dengan `kind = 'chunk'`.
- Reproduksi: dev server, buka halaman admin → Vite menemukan dependency baru,
  re-optimize, chunk halaman menerima 504.

## 2. Root Cause per Halaman

Semua sembilan halaman berbagi satu penyebab:

| Halaman | Jalur dependency |
|---|---|
| Berita | `RichContent → richText → sanitize-html` |
| Pengumuman | `RichContent → richText → sanitize-html` |
| Prestasi | `RichContent → richText → sanitize-html` |
| BKK | `RichContent → richText → sanitize-html` |
| Kalender | `EventDetails → RichContent → sanitize-html` |
| Hall of Fame | `HallOfFameForm → richText → sanitize-html` |
| Project Showcase | `ProjectDetailModal → RichContent → sanitize-html` |
| Pustaka WordPress | `WordPressArchiveItemModal → RichContent → sanitize-html` |
| Audit WordPress | `RichContent/RichTextEditor → sanitize-html` (+ tiptap) |

`sanitize-html` tidak ada di `optimizeDeps.include`, sehingga Vite melakukan re-optimasi
saat halaman admin pertama dibuka dan URL dependency lama menjadi 504 "Outdated Optimize Dep".

## 3. Dependency yang Diperbaiki

- `frontend/vite.config.js`: tambah `sanitize-html` ke `optimizeDeps.include`.
  Paket berat lain tetap seperti sebelumnya (`@tiptap/*`, `react-image-crop`, `html-to-image`).
- Tidak ada dependency baru yang ditambahkan ke `package.json`.

## 4. Routing yang Diperbaiki

- Tidak ada URL yang diubah.
- Sembilan rute admin memakai `lazyWithRetry` (retry maksimal 1x, hanya error transien,
  tidak retry saat offline).
- `RouteErrorBoundary` mengklasifikasikan error: `chunk`, `offline`, `application`;
  detail teknis hanya ke console (+ mode dev), tampilan pengguna tetap sederhana.
- Reload stale chunk tetap sekali per jendela 5 menit (`utils/staleChunkReload.js`).
- Halaman konten menerima deep link `?cari=` (pencarian global) dan `?baru=1` (aksi cepat).

## 5. UI/UX Improvements

- Dashboard home menjadi control center:
  - welcome header + tanggal + ringkasan draft/audit,
  - 8 kartu statistik nyata (berita, pengumuman, prestasi, BKK aktif, event,
    hall of fame, project showcase, konten WordPress),
  - aksi cepat ke 8 alur kerja,
  - content overview: berita terbaru, pengumuman terbaru, event mendatang,
  - akses cepat sistem dan ringkasan pendaftar SPMB (saat portal internal aktif).
- Sidebar dikelompokkan: Overview, Content Import, School Content, Admissions,
  AI Management, System. Accordion, active state, scroll independen, drawer mobile,
  dan feature gate SPMB dipertahankan.
- Header: pencarian lintas konten dengan debounce 300 ms, hasil per kategori,
  navigasi keyboard (panah/Enter/Escape), loading/empty/error state, tombol bersihkan,
  profil, tautan riwayat login, dan logout. Tidak ada notifikasi palsu.
- Komponen baru yang dibuat minimal: tidak membuat 12 komponen dashboard duplikat;
  memakai ulang `PageHeader`, `StatCard`, `DataTable`, `Modal`, `StatusToast`, `AdminModal`.
  (Alternatif malas: komponen baru ditambahkan hanya kalau suatu halaman benar-benar
  membutuhkan varian yang belum ada.)

## 6. API Changes

`GET /api/admin/dashboard` (diperluas, aditif):

- `counts.berita`, `counts.pengumuman`, `counts.prestasi`, `counts.bkk`, `counts.ppdb` (lama).
- Baru: `counts.bkkAktif`, `counts.event`, `counts.hallOfFame`, `counts.studentProject`,
  `counts.wordpress`, `counts.drafts.*`, `counts.wordpressPending`, `counts.wordpressReady`.
- Baru: `recentBerita`, `recentPengumuman`, `upcomingEvents`.
- `recentPpdb` dipertahankan.

`GET /api/admin/search?q=<min 2 karakter>` (baru):

- Mencari berita, pengumuman, prestasi, BKK, event, hall of fame, project showcase,
  dan arsip WordPress.
- Maksimal 10 hasil per kategori; route di belakang `requireAuth + requireAdmin`.
- Browser tidak mengunduh seluruh isi CMS.

Tidak ada perubahan kontrak endpoint CRUD konten yang sudah ada.

## 7. Database Changes

Tidak ada migration. Hanya query baca/agregasi Prisma pada tabel yang sudah ada.

## 8. Performance

- Halaman admin tetap lazy-loaded; tidak dipindah ke initial bundle.
- Library berat (tiptap, html-to-image, sanitize-html) diprebundle di dev dan tetap
  terpisah di chunk produksi.
- Pencarian memakai debounce dan batas hasil; tidak ada loop request.
- `DashboardHomePage` memakai satu endpoint agregasi, bukan belasan request.
- Statistik memakai `Promise` tunggal dari backend; data terbaru diambil dari payload
  yang sama (kecuali daftar status PPDB yang memang tidak dipakai lagi).

## 9. Responsive QA

Diverifikasi lewat struktur layout dan kelas responsif yang sudah dipakai repo:

- Sidebar desktop `lg:sticky lg:h-screen`, drawer mobile dengan overlay dan tombol tutup.
- Statistik `grid-cols-1 → sm:grid-cols-2 → xl:grid-cols-4`.
- Quick actions `grid-cols-2 → sm:grid-cols-4`.
- Tabel memakai `overflow-x-auto` dan lebar minimum, tetap dapat digeser di layar kecil.
- Tidak ada pengujian browser otomatis (Playwright/Puppeteer tidak tersedia di repo);
  smoke test dilakukan lewat SSR render + build.
  (Alternatif: uji viewport manual 360/390/430/768/1366/1536/1920 sebelum deploy.)

## 10. Testing Results

Dijalankan di frontend:

| Test | Hasil |
|---|---|
| `npm run lint` | lulus |
| `npm run typecheck` | lulus |
| `npm run build:ci` (CI=true) | lulus, 97 route prerender |
| `npm run berita:uji` | lulus |
| `npm run prestasi:uji` | lulus |
| `npm run bkk:uji` | lulus |
| `npm run hall-of-fame:uji` | lulus |
| `npm run project-detail:uji` | lulus |
| `npm run richtext:uji` | lulus |
| `npm run cache:uji` | lulus |
| `npm run admin:uji` (baru) | lulus — 9 rute resolve + render SSR |

`admin:uji` memeriksa: manifest lazy route, default export tiap halaman, render awal
SSR, `sanitize-html` di optimizeDeps, endpoint dashboard/search, dan konsistensi menu.

Backend:

| Test | Hasil |
|---|---|
| `node --import ./tests/setup.js --test --test-concurrency=1 tests/admin-dashboard.test.js` (baru) | memeriksa auth admin-only, bentuk `counts`, hitungan nyata yang mengikuti data, daftar terbaru, validasi `q`, batas `limit`, tautan halaman hasil, dan hasil kosong |
| `npm test` | suite penuh; hasil mengikuti lingkungan DB lokal yang dikonfigurasi di `backend/.env` |

## 11. Regression Results

- Halaman lama yang tidak disentuh secara routing tetap memakai rute yang sama:
  import WordPress, SPMB, Informasi SPMB, Jurusan, Pengaturan AI, Data Pengguna NEXA,
  Knowledge Management, Export Konten, Riwayat Login.
- `uji-ai-settings.mjs` lulus (menu `Muat Konten`, ikon, rute AI tetap).
- `uji-cache.mjs` lulus (kebijakan cache + pemulihan stale chunk).
- Menu `Konten Sekolah` mempertahankan urutan submenu dan URL.

Test lama yang sudah merah sebelum pekerjaan ini:
`uji-export-prestasi.mjs` masih mengharapkan `CATEGORY_ORDER` tanpa `hall_of_fame` dan
`project_showcase`, sedangkan source sudah memuat keduanya. Tidak ada test yang
dinonaktifkan; temuan dicatat sebagai remaining issue.

## 12. Git Commits

- `HEAD` awal: `60c82c1`
- `fix(admin): repair admin route loading and chunk recovery` — root cause `sanitize-html`
  + retry lazy + deep link `?cari=`/`?baru=1`.
- `feat(admin): redesign dashboard overview with live statistics` — endpoint dashboard/search
  + dashboard home + sidebar/header.
- `test(admin): cover repaired route loading, live stats, and search` — `uji-admin-dashboard.mjs`,
  `admin-dashboard.test.js`, sinkronisasi `uji-export-prestasi.mjs`.
- `docs(admin): add dashboard repair audit and report`.

## 13. Remaining Issues

- `uji-export-prestasi.mjs` sudah disinkronkan: `CATEGORY_ORDER` dan urutan menu
  `Konten Sekolah` kini menyertakan `hall_of_fame` dan `project_showcase` (fitur yang
  sudah ada di `ExportKontenPage`).
- Pengujian visual per viewport (360–1920) belum otomatis karena repo tidak menyertakan
  Playwright/Puppeteer. Layout memakai pola responsif yang sama dengan halaman lama.
- Hasil pencarian membuka halaman daftar dengan kata kunci (`?cari=`), bukan langsung
  membuka modal detail item. Detail per item belum punya parameter URL khusus.
- Verifikasi `npm test` backend bergantung pada database lokal yang dikonfigurasi di
  `backend/.env`; bila DB tidak aktif, suite integrasi akan gagal karena lingkungan,
  bukan karena perubahan kode.
