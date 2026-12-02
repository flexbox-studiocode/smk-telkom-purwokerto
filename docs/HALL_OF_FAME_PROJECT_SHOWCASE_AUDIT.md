# Audit — Hall of Fame, Project Showcase Siswa, Export Konten, Audit/Publikasi

Tanggal audit: 2026-12-02
Branch: `main` (repo `flexbox-studiocode/smk-telkom-purwokerto`)
Target deploy: `smktelkom-pwt.sch.id`

## 1. Kondisi repository

- `git status`: bersih, tidak ada perubahan belum di-commit.
- `git branch --show-current`: `main`.
- `git fetch origin`: berhasil, local `main` tidak tertinggal dari `origin/main`.
- Commit terakhir: `f7e02e4 refactor(admin): remove unused Nexa management modules`.
- Tidak ada perubahan pengguna yang ditimpa.

## 2. Stack & pola yang dipakai

- Backend: Node.js ≥ 22 (ESM), Express 5, Prisma 7 + MariaDB/MySQL, Zod 4, argon2, multer.
- Frontend: React 19, Vite, React Router, Tailwind v4, lucide-react, tiptap (rich text), GSAP.
- Autentikasi: cookie session + CSRF double-submit (`x-csrf-token`), middleware `requireAuth` + `requireAdmin`.
- Upload: `POST /api/uploads/content` (multer, magic bytes, disimpan lewat `utils/storage.js`, file statis di `/uploads/content-images`).
- Public content filter: model memakai enum `ContentStatus { draft, published }`; public router memfilter `{ status: 'published' }`, admin melihat semua.

### Pola CRUD konten (`backend/src/routes/content.js`)
- Satu factory `createContentRouter(type)` dipakai untuk `berita`, `pengumuman`, `prestasi`, `bkk`.
- `GET /` dan `GET /:idOrSlug` memakai `optionalAuth`: admin melihat draft, publik hanya published.
- `POST/PATCH/DELETE` memakai `requireAuth, requireAdmin`, Zod via `validators/content.js`, error Prisma dipetakan oleh `middleware/error.js` (`P2002` → `duplicate`, `P2025` → `not_found`).

### Pola admin frontend
- Halaman per modul di `frontend/src/pages/admin/<modul>/`: `XPage.jsx`, `XTable.jsx`, `XForm.jsx`, `XModal.jsx`.
- Service per modul di `frontend/src/services/` memakai `apiClient` (`api.get/post/patch/delete`) + `withUploadedImage` untuk unggah gambar.
- Notifikasi sukses/error saat ini berupa banner `role="status"` statis di setiap halaman.

### Export konten (`backend/src/services/contentExport/`)
- Allowlist kategori di `models.js` (`CATEGORY_KEYS`), serializer `sqlSerializer`, `jsonSerializer`, `markdownSerializer`, `wordpressWxrSerializer`, filter `filters.js`.
- Route `backend/src/routes/contentExport.js` (adv admin, allowlist Zod, rate-limit) → `contentExportService.buildContentExport`.
- Frontend `pages/admin/export-konten/ExportKontenPage.jsx` + `services/contentExportService.js`.
- Jumlah record diambil dari database nyata lewat `countContent`.

### Audit & publikasi WordPress
- `backend/src/routes/wordpress.js`, `backend/src/wordpress/archiveRepository.js`.
- Alur: unggah SQL → arsip item (review status: `pending_review` → `ready` → `in_audit` → `imported`/`skipped`/`failed`).
- Import ke CMS: `importToPublicContent(id, actorId, requestedStatus)` menulis `status` sesuai permintaan (`draft`/`published`).

## 3. Temuan (risiko)

1. **Import WordPress (F2):** route `POST /api/admin/wordpress/archive/:id/import` mengambil `req.body?.status` mentah (`?? 'draft'`) tanpa validasi enum. `importToPublicContent` tetap memvalidasi, tetapi kontrak endpoint tidak konsisten dengan route lain yang memakai `enumQuery`. Perbaikan: validasi status di route.
2. **Notifikasi:** belum ada komponen toast animasi yang dipakai bersama; setiap halaman hanya banner statis. Tidak ada notifikasi khusus untuk "audit disimpan", "draft disimpan", "berhasil dipublikasikan", "gagal".
3. **Loading state publish:** form sudah men-disable tombol saat submit, tetapi label/status belum eksplisit per aksi (Simpan Draft vs Publish) dan tidak ada toast hasil berbasis respons backend.
4. **Duplikasi import:** `importToPublicContent` sudah atomik (claim + `already_imported`), aman. Tidak diubah selain validasi status.
5. **Field baru belum ada:** belum ada model Hall of Fame maupun Project Showcase siswa; konten saat ini masih memakai array dummy (`dummyData.js`) — tidak boleh dipakai untuk production.
6. **Export:** belum mengenal kategori `hall_of_fame`/`project_showcase`.

## 4. Arsitektur target

### Backend baru
- Model Prisma `HallOfFame`, `StudentProject`, `StudentProjectImage` + migration.
- `backend/src/validators/hallOfFame.js`, `backend/src/validators/studentProject.js`.
- `backend/src/routes/hallOfFame.js` (router publik + admin), `backend/src/routes/studentProjects.js`.
- Mount di `app.js`: `/api/hall-of-fame`, `/api/student-projects` (publik), `/api/admin/hall-of-fame`, `/api/admin/student-projects` (admin).
- Export: tambah `hall_of_fame`, `project_showcase` di `CATEGORY_KEYS` + definisi field, dan generalisasi serializer agar kedua model (termasuk relasi galeri proyek) terserialisasi di keempat format.

### Frontend baru
- Admin: `pages/admin/hall-of-fame/`, `pages/admin/project-showcase/`.
- Service: `services/hallOfFameService.js`, `services/studentProjectService.js`.
- Publik: `components/hall-of-fame/HallOfFameSection.jsx` (carousel), `components/project-showcase/ProjectShowcaseSection.jsx`, halaman detail `pages/ProjectDetailPage.jsx` (route `/jurusan/project/:slug`).
- Menu: `dummyData.js` `adminMenu` + ikon di `DashboardSidebar.jsx`.
- Toast: `components/dashboard/StatusToast.jsx` dipakai ulang oleh Prestasi/Berita/Pengumuman/Audit.

### Data yang TIDAK diekspor
Users, password, session, token, API key, data PPDB, NEXA, riwayat login, konfigurasi rahasia. Export hanya kategori yang dipilih.

## 5. File yang akan dimodifikasi / dibuat

Backend: `prisma/schema.prisma`, migration baru, `src/app.js`, `src/routes/hallOfFame.js`, `src/routes/studentProjects.js`, `src/routes/wordpress.js`, `src/validators/hallOfFame.js`, `src/validators/studentProject.js`, `src/services/contentExport/{models,sqlSerializer,jsonSerializer,markdownSerializer,wordpressWxrSerializer}.js`.
Frontend: `src/App.jsx`, `src/components/dashboard/DashboardSidebar.jsx`, `src/data/dummyData.js`, halaman/section/service baru, `src/pages/admin/**` untuk toast.
Test: `backend/tests/*`.

## 6. Rencana milestone

1. `feat(cms): add hall of fame alumni management`
2. `feat(cms): add student project showcase management`
3. `feat(public): add hall of fame carousel and project showcase pages`
4. `feat(export): support hall of fame and student project exports`
5. `fix(cms): correct audit draft and publish workflow`
6. `feat(ui): add animated audit and publication notifications`
7. `test(cms): cover alumni projects exports and publishing`

Setiap milestone: implementasi → test → commit → push `origin/main`.
