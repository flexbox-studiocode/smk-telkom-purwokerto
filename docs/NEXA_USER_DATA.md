# Data Pengguna NEXA

## Tujuan

Form pra-chat NEXA mengumpulkan nama, nomor HP, usia, kategori (sekolah/instansi), dan nama sekolah/instansi (opsional). Data ini dipakai untuk menyesuaikan jawaban NEXA dan, sesuai kebijakan retensi sekolah, dapat ditinjau admin berwenang melalui **Dashboard → Data Pengguna NEXA**.

Sebelum perubahan ini, identitas hanya disimpan di `nexa_sessions` dan ikut terhapus saat sesi chat (cookie 24 jam) berakhir. Sekarang profil dipisahkan dari sesi:

- `nexa_users` menyimpan profil pengguna dan masa retensi.
- `nexa_sessions` hanya menyimpan sesi chat; baris sesi boleh kedaluwarsa/dihapus tanpa menghapus profil.
- Relasi `nexa_sessions.nexa_user_id` memakai `ON DELETE SET NULL`. Kolom snapshot di sesi (nama, HP, usia, kategori, instansi) hanya konteks tampilan, **bukan** bukti identitas yang sah.

> Catatan penting (pembaruan keamanan): meskipun FK memakai `ON DELETE SET NULL`, sesi TIDAK lagi dianggap valid bila profilnya hilang. `cariSesiNexa()` memuat relasi `user` dan menolak sesi bila profil tidak ada, masa retensi profil habis, atau token kedaluwarsa. Sesi tak valid dibersihkan cookienya dan chat membalas `401` `session_required` tanpa memanggil provider. Pengguna yang dihapus/di-retensi wajib mendaftar ulang; cookie lama tidak pernah bekerja kembali.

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

Kunci idempotensi **tidak** menjadi kredensial permanen:

- Profil lama hanya dipakai ulang bila masih dalam masa retensi **dan** seluruh isian identik (nama, nomor HP, usia, kategori, instansi). Ketidakcocokan membalas `409` `idempotency_conflict`.
- Bila profil lama sudah kedaluwarsa, kuncinya dilepas (`request_key = NULL`) sebelum profil baru dibuat, sehingga identitas yang sudah mati tidak dapat dihidupkan kembali oleh kunci lama.
- Kunci tidak pernah ditampilkan di UI admin maupun dicatat ke log.

Nomor HP **bukan** identitas unik. Submit ulang tidak membuat profil ganda.

## Endpoint admin

Semua endpoint memakai `requireAuth` + `requireAdmin`, dilindungi CSRF, dan **tidak** tersedia publik. Otorisasi granular memakai middleware `requireNexaPermission` (`backend/src/middleware/nexaPermission.js`):

- `admins.nexa_permissions` bernilai `NULL`/absen → akses penuh (kompatibilitas migrasi admin lama).
- Array non-kosong menjadi allow-list eksplisit. `'*'` berarti semua aksi.
- Izin yang dipakai: `nexa.users.read`, `nexa.users.delete`, `nexa.knowledge.read`, `nexa.knowledge.manage`, `nexa.knowledge.delete`.

- `GET /api/admin/nexa-users?page=1&limit=20&search=nama&category=sekolah|instansi` (`nexa.users.read`)
  - Urut terbaru (`created_at DESC`), paginasi, pencarian nama, filter kategori.
  - Daftar mengembalikan `id`, `fullName`, `organization`, `category`, `age`, `createdAt`, `retentionUntil`, `retentionStatus`. **Tidak** memuat nomor HP.
- `GET /api/admin/nexa-users/:id` (`nexa.users.read`)
  - Detail menambahkan `phone`, `consentAt`, `consentVersion`, `updatedAt`.
  - UUID tidak valid `400`; tidak ditemukan `404`.
- `DELETE /api/admin/nexa-users/:id` (`nexa.users.delete`)
  - Validasi UUID; `404` bila tidak ada.
  - Dalam satu transaksi: hapus percakapan (pesan ikut via cascade) → hapus sesi (semua sesi aktif pengguna dicabut) → hapus profil.
  - Menulis audit minimal `nexa_audit_logs` (`action = nexa_user_deleted`, `target_type = nexa_user`, `detail = { sessions, conversations }`). **Tidak** memuat nama/HP atau isi percakapan.
  - Respons: `{ deleted: true, sessions, conversations }`.

Token sesi, `token_hash`, cookie, dan API key tidak pernah dikembalikan atau dicatat. Nomor HP tidak ditulis ke log.

## UI admin

- Menu sidebar **Menu AI → Data Pengguna NEXA** → `/dashboard/data-pengguna-nexa`.
- Pencarian nama (dengan jeda), filter kategori, paginasi, dan badge status retensi (`Aktif`/`Kedaluwarsa`).
- Nomor HP hanya muncul di modal detail.
- Aksi **Hapus** memakai `Modal` konfirmasi (bukan `confirm()`), menampilkan peringatan bahwa semua sesi dicabut dan pengguna harus mendaftar ulang, lalu memuat ulang daftar. Hasil ditampilkan lewat `StatusToast`.
- Tidak memakai `alert()`; galat ditampilkan inline dan state tabel dipertahankan saat request async.

## Pengujian

- `backend/tests/nexa-users.test.js`: otorisasi admin, daftar tanpa HP, detail dengan HP, pencarian/filter/urutan, paginasi, idempotensi, penolakan kunci idempotensi dengan payload berbeda, sesi tanpa profil valid ditolak, profil lewat retensi ditolak, penghapusan admin (sesi dicabut, percakapan dibersihkan, `404`/`400`), dan penolakan hapus untuk tamu/non-admin.
- `backend/tests/nexa-session.test.js`: validasi persetujuan, normalisasi, dan pemisahan sesi/profil.
- `frontend/scripts/uji-nexa-prechat.mjs`: aturan klien dan server sepakat, termasuk persetujuan wajib.