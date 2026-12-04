# Knowledge Management NEXA

## Tujuan

Admin dapat mengunggah dokumen resmi sekolah (PDF, Markdown, TXT, DOC, DOCX),
meninjau teks hasil ekstraksi, lalu **secara eksplisit menyetujui** indexing.
Dokumen hanya dipakai NEXA sebagai sumber jawaban setelah disetujui. Tidak ada
auto-publish.

## Alur status

```
upload → (ekstraksi) → ready_for_review → [admin setujui] → processing → indexed
                                              │                             │
                                              └──────── gagal ──→ failed ───┘ (bisa indexing ulang)
indexed/failed/ready_for_review → [arsipkan] → archived (keluar dari retrieval)
```

| Status | Arti |
| --- | --- |
| `uploaded` | Cadangan status awal; unggahan normal langsung `ready_for_review`. |
| `processing` | Sedang diekstraksi/di-embedding. |
| `ready_for_review` | Teks terekstraksi, menunggu persetujuan admin. `enabled = false`. |
| `indexed` | Chunk + embedding tersimpan, dokumen aktif (`enabled = true`). |
| `failed` | Ekstraksi/embedding gagal; pesan aman tersimpan di `status_message`. |
| `disabled` | Nonaktif (legacy). |
| `archived` | Diarsipkan; `enabled = false`, dikeluarkan dari retrieval. |

`archived` dan `enabled = false` **selalu** dikeluarkan dari retrieval
(filter pada `vectorStore.retrieveKnowledge`: `document.enabled = true AND
document.status = 'indexed'`).

## Validasi berkas

- Ekstensi diizinkan: `.pdf`, `.md`, `.txt`, `.doc`, `.docx`.
- Ukuran maksimum 20 MB (dicek ganda: multer `fileSize` + service).
- **Signature / magic byte** diverifikasi: `%PDF-` untuk PDF, `PK` untuk DOCX,
  OLE header `D0 CF 11 E0 A1 B1 1A E1` untuk DOC.
- **DOCX zip-bomb guard**: metadata central directory diperiksa (jumlah entri,
  rasio kompresi, total hasil ekstraksi) sebelum `mammoth` melakukan inflate.
- PDF tanpa layer teks (hasil scan) **ditolak dengan pesan OCR diperlukan**.
  Sistem tidak mengklaim melakukan OCR.
- Tidak ada eksekusi makro: hanya parser murni (`pdf-parse`, `mammoth`,
  `word-extractor`). Tidak memanggil Office/LibreOffice.

## Penyimpanan

- Berkas disimpan **privat** lewat `storage.putPrivate/getPrivate/deletePrivate`.
- Root default: `<UPLOAD_ROOT>/../private-storage`, dapat diarahkan ke volume
  terpisah via `NEXA_PRIVATE_STORAGE_ROOT`. Direktori ini **tidak** disajikan
  sebagai static seperti `uploads/`.
- `file_key`, `source_url`, dan `extracted_preview` tidak pernah dikembalikan
  pada daftar dokumen. Preview hanya disajikan lewat endpoint terautentikasi
  `GET /:id/preview` (dipotong 50.000 karakter saat disimpan).

## Indexing (chunk + embedding)

`knowledgeService.indexKnowledgeDocument(id)`:

1. Set status `processing`.
2. Baca berkas privat, ekstraksi ulang, chunking memakai `chunkSize`/`chunkOverlap` dari pengaturan.
3. Embedding via fitur `embedding` (`embeddingProvider.embedTexts`), dipecah batch kecil, vektor dinormalisasi L2.
4. Ganti seluruh chunk dokumen secara atomik (`replaceDocumentChunks`).
5. Set `indexed`, `enabled = true`, `last_indexed_at`, `approved_at`, `chunk_count`, `word_count`, `page_count`, `checksum`.
6. Kegagalan apa pun → `failed`, `enabled = false`, tanpa menyisakan index separuh jadi.

Dimensi/model/provider vektor diverifikasi agar vektor dari model berbeda tidak
pernah tercampur. Reprocess = panggil `POST /:id/index` lagi (chunk lama diganti).

## Endpoint admin (`/api/admin/nexa-knowledge`)

Semua: `requireAuth` + `requireAdmin` + `requireNexaPermission` + CSRF.

| Method | Path | Izin | Keterangan |
| --- | --- | --- | --- |
| GET | `/` | `nexa.knowledge.read` | Daftar dokumen (200 terbaru), tanpa `fileKey`. |
| GET | `/:id/preview` | `nexa.knowledge.read` | Teks hasil ekstraksi untuk review. |
| POST | `/` | `nexa.knowledge.manage` | Unggah multipart `file`; hasil `ready_for_review`. |
| POST | `/:id/index` | `nexa.knowledge.manage` | Setujui & jalankan indexing. |
| PATCH | `/:id/archive` | `nexa.knowledge.manage` | Arsipkan. |
| DELETE | `/:id` | `nexa.knowledge.delete` | Hapus dokumen + chunk + file privat. |
| GET | `/settings` | `nexa.knowledge.read` | Pengaturan RAG/chunking. |
| PATCH | `/settings` | `nexa.knowledge.manage` | Ubah pengaturan (nilai di-clamp). |

Setiap aksi yang mengubah data menulis `nexa_audit_logs` tanpa PII/isi dokumen.

## UI admin

- Menu **Menu AI → Knowledge Management** → `/dashboard/knowledge-nexa`.
- Area unggah drag-and-drop + pemilih berkas.
- Tabel dokumen: status, jumlah potongan, ukuran, aksi.
- Tombol **Setujui & indexing** (status `ready_for_review`/`failed`/`archived`).
- **Preview teks** memakai `Modal`. Arsip dan hapus memakai `Modal` konfirmasi
  (tanpa `confirm()`); hasil memakai `StatusToast`.

## Pengujian

`backend/tests/nexa-knowledge.test.js`: chunking deterministik tanpa memotong
kata/duplikat; ekstraksi TXT/MD dan penolakan format/signature; otorisasi izin;
unggah → `ready_for_review` + `enabled=false`; preview; arsip → `archived`;
hapus menghapus baris; dokumen belum review tidak punya chunk & tidak lolos
filter retrieval; indexing tanpa provider embedding → `failed` (bukan klaim
palsu); validasi/clamp pengaturan; DOC/DOCX signature palsu ditolak.
