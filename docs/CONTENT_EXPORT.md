# Export Konten Website

Fitur export konten CMS untuk SMK Telkom Purwokerto. Admin dapat mengekspor
konten **Prestasi**, **BKK**, **Berita**, **Pengumuman**, dan **Calendar of
Events** ke empat format: SQL, JSON, Markdown ZIP, dan WordPress WXR/XML.

## Halaman

- Route: `/dashboard/export-konten`
- Komponen: `frontend/src/pages/admin/export-konten/ExportKontenPage.jsx`
- Layanan frontend: `frontend/src/services/contentExportService.js`
- Menu: submenu **Konten Sekolah** (lihat `docs/CONTENT_SCHOOL_NAVIGATION.md`).

Fitur halaman:

- Lima kartu kategori (checkbox) dengan ikon, deskripsi, dan jumlah record dari backend.
- Tombol **Pilih Semua** dan **Hapus Pilihan**.
- Filter status: Semua status / Draft / Published.
- Rentang tanggal opsional.
- Empat pilihan format dengan keterangan dan ekstensi.
- Ringkasan sebelum export: kategori, jumlah tiap kategori, total, status,
  rentang tanggal, format, ekstensi, dan perkiraan nama file.
- Tombol **Export Sekarang** dengan status loading. Unduhan otomatis; notifikasi
  sukses muncul hanya setelah respons biner benar-benar diterima.

## API

| Metode | Path | Keterangan |
| --- | --- | --- |
| GET | `/api/admin/content-export/counts` | Jumlah record per kategori sesuai filter. |
| POST | `/api/admin/content-export` | Membangun dan mengunduh berkas export. |

Semua endpoint: `requireAuth` + `requireAdmin`, CSRF (header `x-csrf-token`),
rate limit, respons error aman, `Cache-Control: private, no-store`.

### Payload POST

```json
{
  "categories": ["prestasi", "bkk", "berita"],
  "format": "json",
  "status": "all",
  "dateFrom": null,
  "dateTo": null
}
```

Allowlist (divalidasi Zod):

- `categories`: `prestasi`, `bkk`, `berita`, `pengumuman`, `events` (minimal satu).
- `format`: `sql`, `json`, `markdown`, `wordpress_wxr`.
- `status`: `all`, `draft`, `published`.
- `dateFrom`/`dateTo`: `YYYY-MM-DD` atau `null`; `dateFrom <= dateTo`.

Nama model, tabel, atau kolom tidak pernah diterima dari klien. Semua nama
berasal dari allowlist server di `backend/src/services/contentExport/models.js`.

## Arsitektur backend

- `backend/src/routes/contentExport.js` — router dan validasi Zod.
- `backend/src/services/contentExportService.js` — orkestrasi (count, fetch,
  batas jumlah, penentuan nama file).
- `backend/src/services/contentExport/models.js` — allowlist kategori, model,
  tabel, kolom, kebijakan tanggal, dan mapping WordPress.
- `backend/src/services/contentExport/filters.js` — pembangun klausa filter (murni).
- `backend/src/services/contentExport/sqlSerializer.js`
- `backend/src/services/contentExport/jsonSerializer.js`
- `backend/src/services/contentExport/markdownSerializer.js`
- `backend/src/services/contentExport/wordpressWxrSerializer.js`
- `backend/src/services/contentExport/zipWriter.js` — penulis ZIP minimal
  (tanpa dependency eksternal).

## Mapping field

### Berita (`berita`)

`id, judul, slug, ringkasan, konten, gambarUrl, penulis, status, createdAt, updatedAt`.

### Pengumuman (`pengumuman`)

`id, judul, slug, ringkasan, konten, gambarUrl, status, tanggal, createdAt, updatedAt`.

### BKK (`bkk`)

`id, perusahaan, posisi, deskripsi, lokasi, tipePekerjaan, deadline, status,
linkPendaftaran, logoUrl, createdAt, updatedAt`.

Status BKK memakai enum `BkkStatus` (**aktif/ditutup**), bukan draft/published,
sehingga filter status draft/published tidak dipaksakan.

### Calendar of Events (`events`)

`id, judul, ringkasan, deskripsi, kategori, tanggalMulai, waktuMulai,
tanggalSelesai, waktuSelesai, lokasi, penyelenggara, gambarUrl, linkInformasi,
status, createdAt, updatedAt`.

Kategori Event: Prisma Client mengembalikan identifier underscore (`awal_pkl`),
sedangkan kolom database memakai hyphen (`awal-pkl`). SQL export memakai nilai
database (hyphen); JSON dan WXR memakai bentuk API (hyphen). Keduanya tidak
pernah mengeluarkan enum yang salah.

### Prestasi (`prestasi`)

`id, judul, slug, kategori, deskripsi, tingkat, instagramUrl, gambarUrl,
tanggal, status, createdAt, updatedAt`.

`kategori` dan `tingkat` berupa teks bebas (mis. "Web Technology", "Nasional");
**tidak** dinormalisasi seperti enum. `tanggal` nullable; record tanpa tanggal
memakai `createdAt` sebagai fallback saat filter tanggal aktif. `status`
memakai enum `ContentStatus` (draft/published), jadi filter status berlaku.

### Pengguna dan data lain

**Tidak diekspor.** Hanya lima kategori di atas. Tidak ada tabel user, admin,
sesi, token, konfigurasi AI, riwayat login, PPDB, atau pengaturan rahasia.

## Filter tanggal

Kebijakan per model (rentang inklusif, batas atas eksklusif ke hari berikutnya,
zona bisnis Asia/Jakarta):

| Kategori | Kolom tanggal | Fallback bila NULL |
| --- | --- | --- |
| Prestasi | `tanggal` | `createdAt` |
| Berita | `createdAt` | — |
| Pengumuman | `tanggal` | `createdAt` |
| BKK | `deadline` | `createdAt` |
| Events | `tanggalMulai` (irisan dengan `tanggalSelesai`) | — |

Event memakai **irisan rentang**: event ikut bila
`tanggalMulai < dateTo+1` dan `(tanggalSelesai ?? tanggalMulai) >= dateFrom`.

## Format 1 — SQL

- Ekstensi `.sql`, target MariaDB/MySQL kompatibel dengan `backend/prisma/schema.prisma`.
- Header: komentar, `SET NAMES utf8mb4;`, `SET time_zone = '+00:00';`,
  `START TRANSACTION;`, INSERT per record, `COMMIT;`.
- INSERT dengan kolom eksplisit (bukan `SELECT *`).
- Escaping: backslash, kutip tunggal (`''`), newline (`\n`), carriage return
  (`\r`), NUL (`\0`), `\x1a`; NULL, boolean, JSON, unicode/emoji, DateTime (UTC),
  dan tanggal (`YYYY-MM-DD`).
- Tidak ada `DROP DATABASE`, `DROP TABLE`, `CREATE USER`, `ALTER USER`, atau
  perubahan kredensial. Tidak memakai `REPLACE INTO`.
- **Strategi duplikat:** INSERT biasa. Restore ke tabel kosong atau database
  baru. Bila primary key sudah ada, restore gagal dengan sengaja (tidak menimpa
  data diam-diam).
- Tidak ada foreign key antar lima tabel ini, sehingga urutan insert bebas.
- **Schema database tujuan harus kompatibel** dengan schema project.

### Cara restore

```bash
mysql -h <host> -u <user> -p <database_tujuan> < smktelkom-konten-YYYYMMDD-HHmmss.sql
```

Restore ke database uji terpisah terlebih dahulu, jangan langsung ke produksi.

## Format 2 — JSON

Struktur berversi:

```json
{
  "format": "smktelkom-content-export",
  "version": 1,
  "exportedAt": "ISO_TIMESTAMP",
  "filters": { "categories": ["berita"], "status": "all", "dateFrom": null, "dateTo": null },
  "metadata": { "totalRecords": 0, "counts": { "berita": 0, "pengumuman": 0, "bkk": 0, "events": 0 } },
  "data": { "berita": [], "pengumuman": [], "bkk": [], "events": [] }
}
```

- Unicode utuh, DateTime ISO 8601, null tetap null.
- Empat kunci `data` selalu ada; kategori yang tidak dipilih berisi array kosong
  (kategori terpilih ada di `filters.categories`).
- Tidak memuat data auth/secret.

## Format 3 — Markdown ZIP

- Ekstensi `.zip` berisi struktur:

```text
smktelkom-export/
  manifest.json
  prestasi/
    prestasi-1-<id>.md
  berita/
    judul-artikel-1-<id>.md
  pengumuman/
    pengumuman-1-<id>.md
  bkk/
    lowongan-1-<id>.md
  events/
    event-1-<id>.md
```

- Setiap `.md` memiliki YAML frontmatter valid (title, category, slug, date,
  status, image, metadata relevan) dan isi: judul, ringkasan, detail, konten.
- Nama file disanitasi lewat `slugify()` dan diberi suffix ID unik; tidak mungkin
  mengandung `../` atau path absolut.
- ZIP dibuat oleh `zipWriter.js` dengan deflate (Node `zlib`), nama UTF-8, dan
  CRC32 yang benar.

## Format 4 — WordPress WXR/XML

- Ekstensi `.xml`, format WordPress eXtended RSS 1.2, dapat diimpor via
  **Tools > Import > WordPress**.
- Namespace: `wp` (`http://wordpress.org/export/1.2/`), `content`
  (`http://purl.org/rss/1.0/modules/content/`), `excerpt`
  (`http://wordpress.org/export/1.2/excerpt/`), `dc`, `wfw`.
- Channel: `title`, `link`, `description`, `pubDate`, `language`, `wp:wxr_version`,
  `wp:base_site_url`, `wp:base_blog_url`, `wp:author`.
- Item: `title`, `link`, `pubDate`, `dc:creator`, `guid`, `content:encoded`,
  `excerpt:encoded`, `wp:post_id`, `wp:post_date`, `wp:post_date_gmt`,
  `wp:comment_status`, `wp:ping_status`, `wp:post_name`, `wp:post_status`,
  `wp:post_parent`, `wp:menu_order`, `wp:post_type`, `wp:post_password`,
  `wp:is_sticky`, `category`, dan `wp:postmeta`.
- `wp:post_date` memakai waktu Asia/Jakarta; `wp:post_date_gmt` memakai UTC.
- XML di-escape dengan benar; HTML dimasukkan lewat CDATA yang membelah `]]>`.

### Mapping konten ke WordPress

| Kategori | Post type | Kategori WordPress | Status |
| --- | --- | --- | --- |
| Prestasi | `post` | Prestasi | `publish`/`draft` sesuai status |
| Berita | `post` | Berita | `publish`/`draft` sesuai status |
| Pengumuman | `post` | Pengumuman | `publish`/`draft` sesuai status |
| BKK | `post` | BKK | selalu `publish`; status asli di `smktelkom_bkk_status` |
| Events | `post` | Calendar of Events | `publish`/`draft` sesuai status |

**Keterbatasan:** seluruh konten dipetakan ke `post` biasa dengan kategori jelas
sebagai **fallback yang selalu dapat diimpor**. File ini **tidak otomatis
mendaftarkan custom post type** di WordPress tujuan. Jika target memiliki CPT
khusus, ubah `wp:post_type` manual atau sesuaikan
`wordpress.postType` di `models.js`.

**Author:** memakai author netral `smktelkom` (nama tampilan "SMK Telkom
Purwokerto"), tanpa email admin internal.

**Media:** WXR **tidak** membawa berkas biner gambar. Hanya **URL** gambar yang
disertakan (di `content:encoded`, `smktelkom_image_url`). Tidak ada HTTP request
ke URL eksternal.

### Cara impor ke WordPress

1. Masuk WordPress tujuan sebagai admin.
2. **Tools > Import > WordPress**.
3. Unggah `smktelkom-wordpress-export-YYYYMMDD-HHmmss.xml`.
4. Pilih author tujuan (author netral `smktelkom` dapat dipetakan).
5. Setelah impor, periksa kategori, status draft/publish, dan gambar (URL saja).

Jangan menguji impor di website produksi; gunakan staging/local.

## Nama file & respons unduhan

| Format | Nama file | Content-Type |
| --- | --- | --- |
| SQL | `smktelkom-konten-YYYYMMDD-HHmmss.sql` | `application/sql; charset=utf-8` |
| JSON | `smktelkom-konten-YYYYMMDD-HHmmss.json` | `application/json; charset=utf-8` |
| Markdown | `smktelkom-konten-YYYYMMDD-HHmmss.zip` | `application/zip` |
| WXR | `smktelkom-wordpress-export-YYYYMMDD-HHmmss.xml` | `application/xml; charset=utf-8` |

Timestamp memakai zona Asia/Jakarta. Respons memakai `Content-Disposition:
attachment`, `Cache-Control: private, no-store`, dan tidak disimpan sebagai file
publik permanen.

## Batas & keamanan

- Batas jumlah record: `CONTENT_EXPORT_MAX_RECORDS` (default 5000). Bila
  terlampaui, API membalas `413 export_too_large` dengan pesan jelas.
- Batching internal per kategori dengan pengaman `take` batas + 1.
- Hanya lima kategori konten yang dapat diekspor (table/column allowlist).
- Tidak ada raw SQL dari input user.

## Testing

- `backend/tests/content-export-serializers.test.js` — unit SQL/JSON/Markdown
  ZIP/WXR, escaping, path traversal, filter tanggal, nama file.
- `backend/tests/content-export-api.test.js` — integrasi endpoint (auth admin,
  counts, filter status/tanggal, keempat format, validasi, tanpa secret).
- `backend/tests/content-export-restore.test.js` — restore SQL nyata ke database
  uji **terpisah** (`smk_telkom_purwokerto_test`), hanya host lokal + nama `_test`.

Jalankan:

```bash
cd backend
npm test
```

## Commit SHA

| Milestone | Commit |
| --- | --- |
| M1 group CMS navigation | `0daa825` |
| M2 export service & serializers | `e8e4e17` |
| M3 export page | `5739fb4` |
| M4 WordPress WXR | `185e6e4` |
| M5 tests & restore coverage | _diisi setelah commit_ |
