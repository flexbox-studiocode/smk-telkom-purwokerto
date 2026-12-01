# Riwayat Login Admin dan Device Tracking

Tanggal implementasi: 1 Desember 2026.

## Tujuan dan batasan

Fitur ini mencatat **login admin yang berhasil**. Fitur tidak membuat mekanisme autentikasi baru dan tidak mengubah format cookie sesi yang sudah ada.

Data yang dicatat:

- snapshot email admin;
- kategori perangkat, nama perangkat bila terdeteksi, OS, browser, dan versinya;
- alamat IP yang telah diekstrak Express;
- waktu login, aktivitas terakhir yang tercatat, logout, kedaluwarsa, dan pencabutan;
- status dan alasan sesi berakhir.

Fitur tidak mencatat password, token plaintext, hash token, cookie, header `Authorization`, atau API key. User-Agent bukan identitas perangkat pasti dan tidak dipakai sebagai faktor autentikasi.

## Arsitektur autentikasi existing

- `POST /api/auth/login` memvalidasi email/password memakai Argon2.
- Token sesi acak dibuat backend. Cookie tetap bernama `session_token`, `httpOnly`, `sameSite: lax`, `secure` hanya pada production, `path: /`.
- Tabel `sessions` menyimpan SHA-256 token (`token_hash`), bukan token plaintext.
- `GET /api/auth/me` memakai `requireAuth` lalu frontend memastikan relasi `admins` sebelum membuka dashboard.
- `POST /api/auth/logout` menghapus sesi aktif dan cookie.
- Hak admin ditentukan relasi `admins`, bukan string `users.role` yang mungkin tertinggal.

## Database

Migration: `backend/prisma/migrations/20261201000000_admin_login_history/migration.sql`.

Tabel baru: `admin_login_history`.

Kolom penting:

- `session_id` — unique, sengaja bukan foreign key ke `sessions`; history tetap valid ketika sesi aktif dihapus.
- `user_id` — nullable FK ke `users`, `ON DELETE SET NULL`; audit tidak ikut terhapus jika akun user dihapus.
- `email_snapshot` — identitas historis bila akun atau email berubah/hilang.
- metadata perangkat/IP/User-Agent;
- `login_at`, `last_activity_at`, `logout_at`, `expires_at`, `revoked_at`;
- enum `status`: `active`, `logged_out`, `expired`, `revoked`;
- enum `end_reason`: `logout`, `expired`, `revoked`, `password_reset`.

Indeks tersedia untuk `(user_id, login_at)`, `(status, login_at)`, `login_at`, serta unique `session_id`.

Tidak ada history palsu untuk sesi yang sudah ada sebelum migrasi. Tabel `sessions` dan seluruh sesi existing tidak dihapus migrasi.

## Alur pencatatan

### Login

1. Backend memvalidasi kredensial.
2. Backend membuat token acak, `sessions` baru, dan waktu server UTC.
3. Bila user memiliki relasi `admins`, backend membaca User-Agent dan `req.ip`.
4. `sessions` dan `admin_login_history` dibuat dalam satu Prisma transaction.
5. Cookie existing dikirim seperti sebelumnya.

Login gagal tidak membuat history. Login non-admin tetap membuat sesi aplikasi biasa, tetapi tidak masuk monitoring admin.

### Logout

Backend mencari sesi dari hash token. Dalam satu transaction, history aktif diubah menjadi `logged_out` dengan `logout_at` server lalu hanya sesi tersebut dihapus. Logout ulang tanpa cookie valid tetap mengikuti respons auth existing (`401`) dan tidak menimpa waktu logout pertama.

### Aktivitas dan kedaluwarsa

`last_activity_at` bersifat perkiraan terakhir aktivitas tercatat. Middleware hanya menulis maksimal sekali per sesi per lima menit; cache proses menghindari query DB pada setiap request.

Status efektif tidak hanya membaca kolom `status`: history `active` dengan `expires_at` lewat selalu tampil `expired` saat query. Middleware yang menemui sesi kedaluwarsa juga menandai history lalu menghapus sesi autentikasi. Tidak ada job wajib dan membuka halaman history tidak memperpanjang sesi.

### Pencabutan sesi

Admin dapat mencabut history `active`. Backend memverifikasi ID history exact, mengubah history menjadi `revoked`, menyimpan `revoked_at` dan `revoked_by`, lalu menghapus hanya sesi dengan `session_id` yang sama dalam transaction. Cookie lama gagal melewati `requireAuth`. Sesi logout, kedaluwarsa, atau sudah dicabut menghasilkan `409` dan tidak dapat dicabut ulang.

Pencabutan sesi sendiri membuat frontend logout lalu redirect ke `/login`.

## Device detection

Parser: `ua-parser-js` versi 2. Parser berada di `backend/src/utils/loginMetadata.js`.

Kategori: `desktop`, `mobile`, `tablet`, `unknown`. OS umum dinormalisasi ke Windows, macOS, Linux, Android, iOS, atau Unknown. Browser dan versi dicatat bila parser menemukannya. Nama device memakai model parser bila tersedia; bila tidak, memakai label umum seperti `Windows Desktop` atau `Android Mobile`. Sistem tidak mengarang model perangkat.

Nilai User-Agent dibatasi 512 karakter dan hanya dirender frontend sebagai teks React, bukan HTML.

## IP dan trust proxy

IP history berasal dari `req.ip`, bukan pembacaan manual `X-Forwarded-For`.

`backend/src/config/proxy.js` hanya mempercayai loopback/local dan rentang Cloudflare atau daftar eksplisit `TRUST_PROXY`. `TRUST_PROXY=true` ditolak karena memungkinkan spoofing. Infrastruktur produksi harus menetapkan rantai proxy nyata secara eksplisit; bila deployment tidak memakai Cloudflare/LiteSpeed, set `TRUST_PROXY` ke IP/subnet proxy aktual atau `false`.

IP adalah data pribadi. List API/UI tidak memuat IP atau User-Agent. Keduanya hanya ada pada endpoint dan modal detail admin.

## Waktu dan timezone

Semua nilai database dibuat `Date` backend, disimpan MySQL sebagai `DATETIME(3)` dengan konvensi UTC aplikasi. Frontend memformat timestamp ISO menggunakan `Intl.DateTimeFormat` dan `Asia/Jakarta` hingga detik, contoh:

`01 Desember 2026, 16:30:45 WIB`

Browser tidak menjadi sumber kebenaran waktu login.

## API admin

Semua endpoint berada di belakang `requireAuth` + `requireAdmin`, validasi Zod, pagination maksimum 100, dan query Prisma terparameterisasi.

- `GET /api/admin/login-history?page&limit&search&status&deviceType&userId&startDate&endDate&sort`
- `GET /api/admin/login-history/stats`
- `GET /api/admin/login-history/:id`
- `POST /api/admin/login-history/:id/revoke`

`/stats` didaftarkan sebelum `/:id`. List tidak menyertakan IP/User-Agent, detail menyertakannya. Tidak ada respons yang menyertakan token atau `tokenHash`.

## Retensi

Kebijakan default implementasi ini: **tidak ada penghapusan otomatis**. Sekolah harus menetapkan retensi tertulis sebelum operasi cleanup dilakukan. Rekomendasi awal: tinjau minimal tahunan, batasi akses ke admin yang membutuhkan, dokumentasikan dasar pemrosesan IP/User-Agent, dan backup sebelum penghapusan batch. Jangan menambahkan cleanup otomatis tanpa persetujuan kebijakan sekolah.

## Deployment dan migrasi produksi

1. Backup database dan review migration.
2. Jalankan `prisma migrate deploy`, bukan `prisma migrate dev`.
3. Jalankan `prisma generate` pada artefak deploy.
4. Pastikan `TRUST_PROXY` sesuai proxy nyata.
5. Uji login admin, `/api/auth/me`, logout, list history, detail, dan revoke di staging.
6. Jangan menjalankan migration production tanpa backup/review.

## Hasil test lokal

- `npx prisma validate` — lulus.
- `npx prisma generate` — lulus.
- Migration lokal `20261201000000_admin_login_history` — diterapkan.
- `node --import ./tests/setup.js --test tests/login-metadata.test.js` — 5 lulus.
- `node --import ./tests/setup.js --test tests/admin-login-history.test.js` — 15 lulus.
- Regression terpilih `tests/auth-events.test.js` dan `tests/trust-proxy.test.js` — 21 lulus.

Hasil suite backend penuh, lint frontend, dan build dicatat setelah perintah selesai dijalankan. Tidak ada hasil yang diklaim sebelum ada output perintah.