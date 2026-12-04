# Deployment NEXA (Profil, Izin, Knowledge, RAG)

Panduan menerapkan perubahan NEXA ke lingkungan produksi. Semua perubahan
bersifat **aditif**; tidak ada tabel/kolom yang dihapus dan tidak ada migrasi
lama yang diedit.

## 1. Prasyarat

- MariaDB/MySQL yang sudah menjalankan migrasi sampai `20261202000000_nexa_ai_management`
  dan `20261130000000_nexa_user_profiles`.
- Backup database sebelum deploy (lihat `docs/MYSQL_BACKUP_GUIDE.md`).
- Direktori penyimpanan privat untuk berkas Knowledge dapat ditulis proses backend.

## 2. Migrasi

Migrasi baru: `backend/prisma/migrations/20261204000000_nexa_knowledge_review_workflow`.

Yang dilakukan (semua aditif):

- `ALTER TABLE nexa_knowledge_documents MODIFY COLUMN status`
  menambah nilai enum `ready_for_review` dan `archived`.
- Menambah kolom: `page_count`, `word_count`, `checksum`, `extracted_preview`,
  `approved_at`, `archived_at`.

Terapkan dan hasilkan client:

```bash
cd backend
npx prisma validate
npx prisma migrate deploy   # menerapkan migrasi tertunda (produksi)
npx prisma generate
```

Jangan memakai `prisma migrate dev` pada produksi. Tidak ada migrasi destruktif
otomatis.

## 3. Variabel lingkungan

Wajib sudah ada (tidak berubah dari sebelumnya):

- `DATABASE_URL`, `SESSION_SECRET`, `FRONTEND_URL`, `MEDIA_BASE_URL`.

Baru / opsional:

| Variabel | Default | Fungsi |
| --- | --- | --- |
| `NEXA_PRIVATE_STORAGE_ROOT` | `<UPLOAD_ROOT>/../private-storage` | Root berkas Knowledge privat. Arahkan ke volume yang tidak disajikan web. |
| `NEXA_EMBEDDING_TIMEOUT_MS` | `20000` | Timeout panggilan embedding. |
| `NEXA_EMBEDDING_BATCH_SIZE` | `64` | Ukuran batch embedding. |

Direktori privat **tidak** boleh berada di dalam folder yang disajikan
`express.static` (mis. `uploads/content-images`).

## 4. Instalasi dependensi backend

Perubahan menambah parser dokumen murni (tanpa makro/Office):

```bash
cd backend
npm ci
```

Menambah `pdf-parse`, `mammoth`, `word-extractor`. `postinstall` menjalankan
`prisma generate`.

## 5. Konfigurasi provider embedding

Embedding memakai fitur terpisah dari chat:

1. Masuk **Pengaturan AI** sebagai admin.
2. Konfigurasikan provider khusus `embedding` (provider + model + API key).
3. Pastikan model yang dipilih benar-benar mendukung endpoint embedding.
4. Verifikasi koneksi lewat uji koneksi pada halaman tersebut.

Tanpa konfigurasi embedding, indexing dokumen akan berstatus `failed` — chat
tetap berjalan memakai konteks kanonik (tidak mengarang sumber).

## 6. Aktivasi RAG

1. Buka **Menu AI → Knowledge Management**.
2. Unggah dokumen, tinjau preview, klik **Setujui & indexing**.
3. Setelah ada dokumen `indexed`, aktifkan **RAG**.
4. Uji satu pertanyaan yang jawabannya hanya ada di dokumen terunggah.

## 7. Izin admin (`admins.nexa_permissions`)

- `NULL`/absen = akses penuh (default admin lama; tidak ada yang berubah).
- Array = allow-list. Izin yang dikenal:
  `nexa.users.read`, `nexa.users.delete`,
  `nexa.knowledge.read`, `nexa.knowledge.manage`, `nexa.knowledge.delete`,
  atau `"*"` untuk semua.

Contoh pembatasan (admin hanya boleh melihat, tidak menghapus):

```json
["nexa.users.read", "nexa.knowledge.read"]
```

## 8. Verifikasi pasca-deploy

- `GET /health` → `{ ok: true, database: "up" }`.
- Login admin, pastikan **Menu AI** berisi tiga submenu.
- Buka Data Pengguna NEXA: daftar tampil, detail menampilkan HP, tombol Hapus
  membuka modal konfirmasi.
- Unggah TXT kecil di Knowledge Management → status `Perlu review`; preview
  menampilkan isi; tanpa provider embedding → indexing `Gagal` (bukan klaim palsu).
- Hapus pengguna uji: sesi lama harus ditolak (`401 session_required`) saat chat.

## 9. Rollback

- Migrasi bersifat aditif: kolom baru dapat dibiarkan bila kode di-rollback.
  Enum `ready_for_review`/`archived` tidak mengganggu kode lama.
- Untuk rollback penuh, pulihkan backup sebelum deploy (lihat `docs/MYSQL_BACKUP_GUIDE.md`).
- Jangan menjalankan `prisma migrate reset` pada produksi.
