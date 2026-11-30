# Data Pengguna NEXA

## Tujuan

Form pra-chat NEXA mengumpulkan nama, nomor HP, usia, kategori (sekolah/instansi), dan nama sekolah/instansi (opsional). Data ini dipakai untuk menyesuaikan jawaban NEXA dan, sesuai kebijakan retensi sekolah, dapat ditinjau admin berwenang melalui **Dashboard → Data Pengguna NEXA**.

Sebelum perubahan ini, identitas hanya disimpan di `nexa_sessions` dan ikut terhapus saat sesi chat (cookie 24 jam) berakhir. Sekarang profil dipisahkan dari sesi:

- `nexa_users` menyimpan profil pengguna dan masa retensi.
- `nexa_sessions` hanya menyimpan sesi chat; baris sesi boleh kedaluwarsa/dihapus tanpa menghapus profil.
- Relasi `nexa_sessions.nexa_user_id` memakai `ON DELETE SET NULL`, sehingga sesi lama tetap valid bila profil dihapus.

## Skema dan migrasi

Migrasi: `backend/prisma/migrations/20261130000000_nexa_user_profiles/migration.sql`.

- Tabel baru `nexa_users`: `id`, `request_key` (unik, nullable), `full_name`, `phone`, `age`, `category`, `organization`, `consent_at`, `consent_version`, `retention_until`, `created_at`, `updated_at`.
- Kolom baru `nexa_sessions.nexa_user_id` + foreign key.
- Data lama di `nexa_sessions` disalin ke `nexa_users` dengan ID yang sama, lalu `nexa_user_id` diisi. Tidak ada baris lama yang hilang.
- Tidak ada migrasi yang sudah diterapkan yang diedit.

Perintah lokal:

```bash
cd backend
npx prisma validate
npx prisma generate
npx prisma migrate deploy
```

## Persetujuan dan retensi

- `persetujuan: true` wajib dikirim klien dan diperiksa ulang server; request langsung tanpa persetujuan ditolak `400`.
- `consent_at` dan `consent_version` direkam saat profil dibuat. Versi kebijakan: `PRIVACY_POLICY_VERSION` di `backend/src/modules/stela/prechat.mjs`.
- `retention_until` dihitung dari `NEXA_PROFILE_RETENTION_DAYS` (default 365 hari).
- Sesi chat berakhir terpisah dari masa retensi profil. Teks persetujuan dan halaman Kebijakan Privasi tidak lagi mengklaim data dihapus otomatis setelah sesi berakhir.

## Idempotensi

Klien mengirim `idempotencyKey` unik per form. Server:

1. Mencari profil dengan `request_key` tersebut; bila ada, profil lama dipakai kembali.
2. Bila belum ada, membuat profil baru.
3. Bila dua request balapan, unique constraint `P2002` ditangani dengan mengambil profil pemenang.

Nomor HP **bukan** identitas unik. Submit ulang tidak membuat profil ganda.

## Endpoint admin

Semua endpoint memakai `requireAuth` + `requireAdmin` dan tidak tersedia publik.

- `GET /api/admin/nexa-users?page=1&limit=20&search=nama&category=sekolah|instansi`
  - Urut terbaru (`created_at DESC`), paginasi, pencarian nama, filter kategori.
  - Daftar mengembalikan `id`, `fullName`, `organization`, `category`, `age`, `createdAt`, `retentionUntil`, `retentionStatus`. **Tidak** memuat nomor HP.
- `GET /api/admin/nexa-users/:id`
  - Detail menambahkan `phone`, `consentAt`, `consentVersion`, `updatedAt`.
  - UUID tidak valid `400`; tidak ditemukan `404`.

Token sesi, `token_hash`, cookie, dan API key tidak pernah dikembalikan atau dicatat. Nomor HP tidak ditulis ke log.

## UI admin

- Menu sidebar **Data Pengguna NEXA** → `/dashboard/data-pengguna-nexa`.
- Pencarian nama (dengan jeda), filter kategori, paginasi, dan badge status retensi (`Aktif`/`Kedaluwarsa`).
- Nomor HP hanya muncul di modal detail.
- Tidak memakai `alert()`; galat ditampilkan inline dan state tabel dipertahankan saat request async.

## Pengujian

- `backend/tests/nexa-users.test.js`: otorisasi admin, daftar tanpa HP, detail dengan HP, pencarian/filter/urutan, paginasi, idempotensi, dan profil yang bertahan setelah sesi dihapus.
- `backend/tests/nexa-session.test.js`: validasi persetujuan, normalisasi, dan pemisahan sesi/profil.
- `frontend/scripts/uji-nexa-prechat.mjs`: aturan klien dan server sepakat, termasuk persetujuan wajib.