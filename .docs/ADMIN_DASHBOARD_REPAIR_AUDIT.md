# Audit Perbaikan Admin Dashboard — SMK Telkom Purwokerto

Tanggal audit: 2026-12-09
Branch: `main`
Commit dasar: `60c82c1` (`fix(ai): send uppercase thinkingLevel MINIMAL for Gemini 3.x`)
Basis: source lokal (working tree bersih saat audit dimulai, sama dengan `origin/main`).

---

## 1. Ringkasan Eksekutif

Sembilan halaman admin menampilkan layar **"Halaman Gagal Dimuat"**. Layar itu berasal dari
`frontend/src/pages/ErrorPage.jsx` dengan `kind = 'chunk'`, artinya `RouteErrorBoundary`
menangkap kegagalan *dynamic import* (chunk), bukan error render halaman.

Penyebabnya **satu dan sama**, bukan sembilan bug terpisah:

> Semua sembilan halaman — langsung atau lewat komponen bersama — mengimpor
> `RichContent`/`richText` → `sanitize-html`. Paket `sanitize-html` **tidak** ada di
> `optimizeDeps.include`. Saat halaman admin pertama dibuka di dev server, Vite baru
> menemukan paket itu, menjalankan ulang `optimizeDeps`, mengganti hash URL dependency,
> lalu chunk halaman yang sedang dimuat menerima **HTTP 504 "Outdated Optimize Dep"**.
> Dynamic import gagal → `RouteErrorBoundary` menampilkan "Halaman Gagal Dimuat".

Build produksi (`vite build`) sendiri berhasil: seluruh modul resolve. Jadi kegagalan
adalah kegagalan *runtime/dev dependency optimization* + chunk lama, bukan import path salah.

---

## 2. Baseline

| Item | Kondisi |
|---|---|
| `git status` | bersih, tidak ada perubahan belum commit |
| Branch | `main`, up to date dengan `origin/main` |
| Build | `vite build` sukses; semua chunk 9 halaman terbentuk |
| Lint | (sebelum perubahan) perlu diverifikasi ulang; setelah perubahan lulus |
| Dev server | mereproduksi re-optimize dependency saat halaman admin dibuka |

Halaman admin yang berfungsi: Dashboard home, Import WordPress, Manajemen SPMB, Informasi
SPMB, Jurusan, Pengaturan AI, Data Pengguna NEXA, Knowledge Management, Export Konten,
Riwayat Login.

Sembilan halaman gagal:

1. `/dashboard/wordpress/library` — `WordPressLibraryPage.jsx`
2. `/dashboard/wordpress/audit` — `WordPressAuditPage.jsx`
3. `/dashboard/prestasi` — `prestasi/PrestasiPage.jsx`
4. `/dashboard/berita` — `berita/BeritaPage.jsx`
5. `/dashboard/pengumuman` — `pengumuman/PengumumanPage.jsx`
6. `/dashboard/bkk` — `bkk/BkkPage.jsx`
7. `/dashboard/kalender` — `kalender/KalenderAdminPage.jsx`
8. `/dashboard/hall-of-fame` — `hall-of-fame/HallOfFamePage.jsx`
9. `/dashboard/project-showcase` — `project-showcase/ProjectShowcasePage.jsx`

---

## 3. Root Cause

### 3.1 Rantai dependency bersama

| Halaman | Modul perantara → paket bermasalah |
|---|---|
| Berita | `BeritaPage → RichContent → richText → sanitize-html`; `BeritaForm → richText` |
| Pengumuman | `PengumumanPage → RichContent → richText → sanitize-html` |
| Prestasi | `PrestasiPage → RichContent → richText → sanitize-html` |
| BKK | `BkkPage → RichContent → richText → sanitize-html` |
| Kalender | `KalenderAdminPage → EventDetails → RichContent → sanitize-html` |
| Hall of Fame | `HallOfFamePage → HallOfFameForm → richText → sanitize-html` |
| Project Showcase | `ProjectShowcasePage → ProjectDetailModal → RichContent → sanitize-html` |
| Pustaka WordPress | `WordPressLibraryPage → WordPressArchiveItemModal → RichContent → sanitize-html` |
| Audit WordPress | `WordPressAuditPage → RichContent/RichTextEditor → sanitize-html` + tiptap |

`frontend/vite.config.js` sudah mem-prebundle `@tiptap/*`, `react-image-crop`, dan
`html-to-image` (perbaikan commit `a777db2`), tetapi melewatkan `sanitize-html`.

### 3.2 Faktor pendukung

- **Stale chunk setelah deploy** sudah ditangani `utils/staleChunkReload.js` (reload sekali).
- **Error boundary terlalu generik**: pesan "Halaman Gagal Dimuat" tidak membedakan chunk
  hilang, jaringan putus, dan exception runtime; diagnosis hanya mungkin lewat console.
- **Tidak ada retry terbatas** untuk dynamic import yang gagal karena gangguan jaringan sesaat.
- **Rate limit dev** sebelumnya sudah dinaikkan ke 3000/15 menit pada `NODE_ENV=development`.

---

## 4. File yang Diperiksa

Frontend:

- `src/App.jsx` — lazy import + rute dashboard.
- `src/components/RouteErrorBoundary.jsx`, `src/pages/ErrorPage.jsx`, `src/utils/staleChunkReload.js`.
- `vite.config.js` — `optimizeDeps.include`, `manualChunks`.
- `src/pages/admin/**` — sembilan halaman + form/modal/tabel terkait.
- `src/components/RichContent.jsx`, `src/utils/richText.js`, `src/components/dashboard/RichTextEditor.jsx`.
- `src/context/AdminDataContext.jsx`, `src/context/AuthContext.jsx`, `src/router/ProtectedRoute.jsx`.
- `src/components/dashboard/DashboardLayout.jsx`, `DashboardSidebar.jsx`, `DashboardHeader.jsx`.
- `src/pages/dashboard/DashboardHomePage.jsx`, `src/services/dashboardService.js`.
- `src/data/dummyData.js` (definisi `adminMenu`).

Backend:

- `src/routes/admin.js` — auth admin, dashboard, PPDB, AI, riwayat login.
- `prisma/schema.prisma` — model Berita, Pengumuman, Prestasi, BKK, Event, HallOfFame,
  StudentProject, WordPressArchiveItem, Ppdb.
- Route konten terkait: `berita`, `pengumuman`, `prestasi`, `bkk`, `events`,
  `wordpress`, `hallOfFame`, `studentProjects`.

---

## 5. Kondisi CRUD per Halaman (sebelum perbaikan)

| Halaman | Service/endpoint | CRUD | Catatan |
|---|---|---|---|
| Pustaka WordPress | `wordpressArchiveService` → `/api/admin/wordpress/...` | Read, filter, bulk, detail, import | Gagal dimuat karena chunk |
| Audit WordPress | endpoint audit + `RichTextEditor` | Read, edit, save, import, AI assist | Gagal dimuat karena chunk |
| Prestasi | `prestasiService` → `/api/prestasi` + admin | Create/Read/Update/Delete + upload | Gagal dimuat karena chunk |
| Berita | `beritaService` | CRUD + publish + slug | Mendukung `?cari=` |
| Pengumuman | `pengumumanService` | CRUD + publish | — |
| BKK | `bkkService` | CRUD + filter + deadline | — |
| Kalender | `eventService` + `useEvents` | CRUD event + kalender | Timezone via `utils/calendar` |
| Hall of Fame | `hallOfFameService` | CRUD + export PNG/PDF/print | `html-to-image` prebundled |
| Project Showcase | `studentProjectService` | CRUD + anggota/galeri | — |

Backend CRUD sudah tersedia; **tidak perlu endpoint CRUD duplikat**.

---

## 6. Rencana Perbaikan (dieksekusi)

1. **Root cause**: tambahkan `sanitize-html` ke `optimizeDeps.include` (bukan semua paket).
2. **Retry terbatas** untuk lazy import via `utils/lazyRetry.js` (`lazyWithRetry`, 1 retry,
   hanya untuk error transien, tidak saat offline atau error permanen).
3. **Error boundary diagnostik**: klasifikasi `chunk`/`offline`/`application`, detail teknis
   hanya di console + mode dev, layar publik tetap sederhana.
4. **Dashboard redesign**: statistik nyata dari endpoint agregasi backend (berita,
   pengumuman, prestasi, BKK aktif, event, hall of fame, project showcase, WordPress),
   quick actions, content overview, event mendatang, ringkasan draft/audit.
5. **Backend**: perluas `GET /api/admin/dashboard` dan tambah `GET /api/admin/search`
   (dibatasi per kategori, hanya untuk admin).
6. **Sidebar**: kelompok Overview / Content Import / School Content / Admissions / AI
   Management / System. URL dan feature gate SPMB dipertahankan.
7. **Header**: pencarian lintas konten dengan debounce, navigasi keyboard, loading/empty/
   error state; profil, logout, tautan riwayat login (tanpa notifikasi palsu).
8. **Deep link**: halaman konten menerima `?cari=` dan `?baru=1` (buka form tambah) dari
   pencarian global dan quick action.
9. **UI reuse**: memakai komponen dashboard yang sudah ada (`PageHeader`, `StatCard`,
   `DataTable`, `Modal`, `StatusToast`, `AdminModal`) alih-alih membuat 12 komponen baru.
10. **Regression test**: `scripts/uji-admin-dashboard.mjs`, dijalankan bersama lint,
    typecheck, build, dan test konten yang sudah ada.

---

## 7. Risiko Regression & Mitigasi

| Risiko | Mitigasi |
|---|---|
| Perubahan `adminMenu` memecah sidebar | Struktur `children` & label `Muat Konten` dipertahankan (dicek `uji-ai-settings.mjs`, `uji-export-prestasi.mjs`) |
| Endpoint dashboard berubah bentuk | Field lama (`counts.berita`, `counts.bkk`, `recentPpdb`) dipertahankan; field baru aditif |
| Query pencarian membebani DB | `q` minimal 2 karakter, `limit` maksimal 10 per kategori, route di belakang `requireAuth + requireAdmin` |
| Retry lazy import menyebabkan loop | Maksimal 1 retry, hanya error transien, berhenti saat offline/no-storage |
| `?baru=1` membuka modal tak diinginkan | Hanya dibaca saat mount; dipakai quick action dashboard |
| Perubahan Deep link menghapus `?cari=` Berita | `BeritaPage` tetap memakai `?cari=` dan kini juga `?baru=1` |
| Test lama bergantung urutan menu | Urutan `Konten Sekolah` tidak diubah |

---

## 8. Catatan Test yang Sudah Merah Sebelum Perubahan

`frontend/scripts/uji-export-prestasi.mjs` mengharapkan `CATEGORY_ORDER` hanya berisi
`prestasi, bkk, berita, pengumuman, events`, sedangkan source saat ini sudah menambahkan
`hall_of_fame` dan `project_showcase` (fitur setelah test ditulis). Kegagalan ini **sudah
ada pada commit dasar** dan bukan akibat perubahan dashboard.

Status akhir: test sudah disinkronkan dengan source saat ini (menambahkan
`hall_of_fame` dan `project_showcase` pada `CATEGORY_ORDER` dan urutan menu
`Konten Sekolah`). Tidak ada test yang dinonaktifkan.
