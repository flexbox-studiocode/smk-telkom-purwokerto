# Audit & Rencana Revisi — Hall of Fame & Project Showcase Siswa

Tanggal revisi: 2026-12-02  
Branch: `main` (repo `flexbox-studiocode/smk-telkom-purwokerto`)  
Commit terakhir yang akan dipush: `3d4707a test(cms): cover alumni profiles and project members`

## 1. Kondisi repository setelah revisi

- `git status`: bersih, tidak ada perubahan belum di-commit.
- Branch aktif: `main`.
- Remote `origin/main` SHA: `3d4707ab59111f16219c2a4033fa82b05d361837`.
- Empat milestone sudah di-commit dan push terpisah:
  1. `3ad2245 feat(hall-of-fame): support student and alumni profiles`
  2. `2fe8fd3 feat(project-showcase): support multiple project members`
  3. `8525c54 feat(export): include hall of fame types and project members`
  4. `3d4707a test(cms): cover alumni profiles and project members`

## 2. Perubahan utama

### 2.1 Hall of Fame — Pelajar & Alumni

**Database** (`backend/prisma/schema.prisma` + migrasi)
- Menambahkan enum `HallOfFameProfileType { pelajar, alumni }`.
- Menambahkan kolom: `jenis_profil`, `kelas`, `prestasi`, `aktivitas_sekarang`.
- Mempertahankan kolom lama: `tahun_lulus`, `program_keahlian`, `jabatan_sekarang`, `nama_instansi`, `logo_instansi_url`, `deskripsi`, `linkedin_url`, `urutan`, `status`.
- Migrasi `20261202020000_hall_of_fame_profile_types` menandai existing data sebagai `alumni` (default) sehingga data lama tetap terbaca tanpa perubahan manual.

**Validasi** (`backend/src/validators/hallOfFame.js`)
- `jenisProfil` enum `pelajar`/`alumni`.
- `superRefine` memaksa:
  - Pelajar wajib `programKeahlian` & `kelas`.
  - Alumni wajib `tahunLulus`.
- `normalizeHallOfFame()` mengosongkan field yang tidak relevan untuk jenis profil terpilih sehingga pergantian jenis tidak meninggalkan data usang.

**Backend route** (`backend/src/routes/hallOfFame.js`)
- List/detail public hanya `published`, admin (via `optionalAuth`) melihat draft.
- POST/PATCH menjalankan normalisasi + validasi ulang.

**Frontend admin** (`frontend/src/pages/admin/hall-of-fame/HallOfFameForm.jsx`, `HallOfFamePage.jsx`)
- Radio pilihan jenis profil (Pelajar / Alumni) dengan ikon.
- Field conditional: Pelajar menampilkan `kelas`, `prestasi`, `aktivitasSekarang`; Alumni menampilkan `tahunLulus`, `jabatanSekarang`, `linkedinUrl`.
- Copy halaman dan tombol disesuaikan dari "Alumni" menjadi "Profil".
- Validasi lokal memblokir simpan bila field wajib jenis profil kosong.

**Frontend publik** (`frontend/src/components/hall-of-fame/HallOfFameSection.jsx`)
- Kartu menampilkan `kelas` untuk pelajar dan `aktivitasSekarang`/`prestasi`; alumni tetap seperti semula.

### 2.2 Hall of Fame — Urutan unik

**Backend** (`backend/src/routes/hallOfFame.js`)
- Fungsi `assertOrderAvailable(urutan, excludeId)` mengecek duplikat sebelum create/update.
- Duplikat mengembalikan HTTP 409 dengan `code: 'ORDER_ALREADY_USED'` dan pesan:  
  "Nomor urutan ini sudah digunakan oleh profil Hall of Fame lain. Silakan gunakan nomor urutan yang berbeda."
- Update profil diri sendiri tetap boleh memakai `urutan` miliknya.

**Database**
- Migrasi `20261202040000_hall_of_fame_unique_urutan` membuat `CREATE UNIQUE INDEX hall_of_fame_urutan_key ON hall_of_fame(urutan)`.
- Sebelum membuat index, backend tidak memiliki duplikat `urutan` (audit existing data dilakukan via `groupBy`).

**Frontend** (`frontend/src/pages/admin/hall-of-fame/HallOfFameForm.jsx`)
- Menampilkan daftar nomor urutan yang tersedia.
- Blokir submit lokal bila nomor sudah dipakai profil lain.
- `HallOfFamePage` mengirim `usedOrders={items}` dan `currentId` agar nomor milik sendiri dikecualikan.

### 2.3 Project Showcase — Multiple Members

**Database** (`backend/prisma/schema.prisma` + migrasi)
- Model baru `StudentProjectMember` dengan FK cascade ke `StudentProject`.
- Migrasi `20261202030000_student_project_members` membuat tabel dan memindahkan data lama `nama_siswa`/`kelas`/`program_keahlian` menjadi satu record anggota (tanpa menghapus kolom lama).

**Backend route** (`backend/src/routes/studentProjects.js`)
- `include` query mencakup `members` terurut.
- `toProjectData()` memisahkan data proyek, images, dan members.
- PATCH mengganti anggota secara atomik di dalam `$transaction`.
- DELETE cascade otomatis karena FK `ON DELETE CASCADE`.
- Payload legacy `namaSiswa`/`kelas`/`programKeahlian` masih diterima dan dikonversi menjadi satu member agar data lama tetap terbaca.

**Validasi** (`backend/src/validators/studentProject.js`)
- `studentProjectMemberSchema` memvalidasi `nama` (wajib, non-kosong), `kelas`, `programKeahlian`, `urutan`.
- `members` array max 100, images max 30.

**Frontend admin** (`frontend/src/pages/admin/project-showcase/ProjectShowcaseForm.jsx`)
- Bagian "Anggota Tim / Siswa" dengan baris input per anggota (nama, kelas, program keahlian) dan tombol hapus.
- Tombol `+ Tambah Anggota`.
- Validasi nama kosong menghasilkan error form.
- `studentProjectService.parse()` mengirim array `members` ke backend.

**Frontend publik**
- `ProjectDetailPage.jsx`: menambahkan bagian "Tim Pengembang / Anggota Proyek" dengan daftar anggota terurut; disembunyikan bila kosong.
- `JurusanShowcaseSection.jsx`: kartu proyek menampilkan "Dikerjakan oleh N siswa" bila member > 1, atau nama member pertama / `namaTim` / `namaSiswa`.

### 2.4 Export Konten

**Models** (`backend/src/services/contentExport/models.js`)
- `hall_of_fame`: field baru `jenisProfil`, `kelas`, `prestasi`, `aktivitasSekarang`.
- `project_showcase`: relasi `members` dengan `select` kolom anggota.
- `selectFor()` sekarang juga memilih relasi yang terdaftar.

**Serializer** (semua 4 format)
- **JSON**: `members` muncul sebagai array bersarang; `jenisProfil` diberikan.
- **SQL**: INSERT induk `student_projects` diikuti INSERT `student_project_members` dengan UUID asli, FK `project_id`, timestamp asli.
- **Markdown**: frontmatter `profile_type`, `class`, `achievement`, `current_activity`; section "Anggota Tim" untuk proyek.
- **WordPress WXR**: postmeta `smktelkom_hof_profile_type`, `smktelkom_hof_class`, `smktelkom_hof_achievement`, `smktelkom_hof_current_activity`, `smktelkom_project_member_N_*`, serta daftar anggota di dalam konten HTML.

## 3. Pengujian

### 3.1 Test yang berhasil

| Suite | Hasil |
|-------|-------|
| `node --test tests/content-export-serializers.test.js` | 23 pass, 0 fail |
| `node --test tests/content-export-api.test.js` | 12 pass, 0 fail |
| `node --test tests/hall-of-fame-project-showcase.test.js` | 11 pass, 0 fail |
| `npm run prisma:validate` | valid |
| `npm run prisma:generate` | sukses |
| `npm run db:migrate` (deploy) | sukses |
| `npm run lint` (frontend) | 0 error |
| `npm run build` (frontend) | 125 public routes prerendered |

### 3.2 Test penuh backend

`npm test` dijalankan tetapi berjalan lebih dari 5 menit dan masih aktif di background. Output sementara menunjukkan banyak test unit berjalan normal, tetapi suite belum selesai. Seperti catatan sebelumnya, full suite belum dapat diverifikasi clean karena durasi/limit; hanya targeted suites di atas yang diklaim lulus.

## 4. Risiko & catatan migrasi

- Kolom legacy `nama_siswa`, `kelas`, `program_keahlian` pada `student_projects` masih ada dan belum dihapus, sesuai instruksi "retire old fields in a separate later migration only after confirming unused".
- Unique index `hall_of_fame_urutan_key` aman karena tidak ada duplikat existing.
- Migrasi anggota dari data lama tidak menghapus atau mengubah baris proyek.

## 5. Rekomendasi tindak lanjut

1. Setelah data lama `student_projects.nama_siswa`/`kelas`/`program_keahlian` benar-benar tidak dipakai UI/API, buat migrasi penghapusan kolom legacy.
2. Pertimbangkan menambahkan route test untuk `/api/hall-of-fame` yang memverifikasi 409 `ORDER_ALREADY_USED` juga dari sisi Prisma unique constraint.
3. Pantau full backend test suite agar dapat selesai; jika timeout, perlu evaluasi urutan atau isolasi test.
