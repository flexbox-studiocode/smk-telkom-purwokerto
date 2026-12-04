# Audit Modul Manajemen AI — NEXA AI

**Repository:** `smk-telkom-purwokerto`
**Branch kerja:** `main`
**Tanggal audit:** 2 Desember 2026
**Cakupan:** Riwayat Percakapan, Analitik Penggunaan AI, Knowledge Base AI (RAG), Log Aktivitas AI
**Status:** Audit selesai — dasar implementasi Phase 1–6

---

## 1. Arsitektur NEXA saat ini

### 1.1 Ringkasan stack

| Lapisan | Teknologi |
|---|---|
| Frontend | React 19 + Vite 8, React Router 7, Tailwind 4, Lucide, TipTap |
| Backend | Node.js 22, Express 5, Zod 4, `express-rate-limit`, `helmet`, `multer` |
| Database | MySQL/MariaDB 10.x via `@prisma/adapter-mariadb` + Prisma 7.10.1 |
| Provider AI | Gemini, OpenAI, Anthropic, DeepSeek, OpenRouter, Groq, Qwen, Custom OpenAI-compatible |
| Auth admin | Sesi cookie httpOnly (`session_token`) + CSRF double-submit |
| Storage | Lokal privat via `backend/src/utils/storage.js` (bucket di `UPLOAD_ROOT`) |

Backend tidak memakai Supabase untuk database operasional. Supabase hanya sumber arsip ETL satu kali. Semua query lewat Prisma dengan driver adapter MariaDB.

### 1.2 Titik masuk backend

- `backend/src/server.js` — bootstrap, validasi `AI_CONFIG_ENCRYPTION_KEY`, cron pembersih sesi NEXA kedaluwarsa tiap jam.
- `backend/src/app.js` — middleware global (helmet, CORS, JSON limit 1 MB, cookie, rate limit global, same-origin check, CSRF), lalu mount router.
- Router AI: `backend/src/routes/ai.js` (`/api/ai`).
- Router admin: `backend/src/routes/admin.js` (`/api/admin`, semua lewat `requireAuth, requireAdmin`).

### 1.3 Service AI yang sudah ada

| File | Peran |
|---|---|
| `services/aiProviderRegistry.js` | Allowlist provider; `normalizeProvider`, `getAiProvider`, `requireAiProvider`, `listAiProviders` |
| `services/aiProvider.js` | Lapisan kompatibilitas: `callAiProvider`, `testAiProviderConnection`, `verifyAiProviderApiKey`, `listAiProviderModels`, `validateProviderConfig` |
| `services/aiProviderShared.js` | Anti-SSRF (`validateEndpoint`, `resolveHostnameSafely`), runner HTTP (`sendProviderRequest`, `redirect: 'error'`), `defineAdapter`, `generateResponse`, `listModels`, dll. |
| `services/aiProviders/gemini.js` | Adapter Gemini (`x-goog-api-key`, thinkingConfig) |
| `services/aiProviders/openaiCompatible.js` | Adapter OpenAI + turunannya (DeepSeek, OpenRouter, Groq, Qwen, custom) |
| `services/aiProviders/anthropic.js` | Adapter Anthropic |
| `services/aiErrors.js` | `AI_ERROR_CODES`, `AiProviderError`, `classifyProviderError`, `providerErrorDetail` (redaksi secret), pesan aman admin/pengunjung, `httpStatusForCode`, `logProviderEvent` (hanya console), `newRequestId` |
| `services/aiConfigCrypto.js` | AES-256-GCM untuk API key provider; `AI_CONFIG_ENCRYPTION_KEY` base64 32 byte |
| `services/aiRuntimeConfig.js` | Resolusi konfigurasi: baris DB `ai_provider_configs` menang, fallback env; cache 15 detik; `recordAiCheck`/`noteRuntimeResult` |

**Catatan penting:** `logProviderEvent` hanya menulis ke `console.warn/error`. Tidak ada persistensi log teknis.

### 1.4 Konfigurasi provider AI

- Tabel `ai_provider_configs` (1 baris per fitur: `stela`, `nexttel`).
- Kolom: `feature` (UNIQUE), `provider`, `endpoint`, `model`, `encrypted_api_key`, `encryption_version`, `enabled`, `last_check_code`, `last_checked_at`, `updated_by`, timestamp.
- `resolveAiConfig(service)` membaca baris DB; bila tidak ada, fallback env lama (`STELA_API_KEY`/`GEMINI_API_KEY`/`NINEROUTER_KEY`, `STELA_PROVIDER_URL`, `STELA_AKTIF`, dst.).
- API key **tidak pernah** dikirim ke browser. `aiPublic()` hanya mengembalikan `configured: true/false`.
- Pengaturan dikelola di `/dashboard/pengaturan-ai` (`AiSettingsPage.jsx` + `services/aiSettingsService.js`).

### 1.5 Alur chatbot NEXA saat ini

1. Pengunjung membuka `/nexa` (atau `/stela`).
2. `StelaChat` memeriksa sesi lewat `GET /api/ai/stela/session`.
3. Bila belum ada: `NexaPrechatForm` meminta nama, HP, usia, kategori, organisasi opsional, dan centang persetujuan privasi.
4. `POST /api/ai/stela/session` — validasi `prechatSchema`, simpan/ambil `NexaUser` idempoten (`requestKey`), buat `NexaSession` + cookie httpOnly 24 jam (`nexa_session`), hapus sesi kedaluwarsa.
5. `POST /api/ai/stela` — body `{ pertanyaan }` (teks atau JSON riwayat maks. 8 pesan; tiap konten dipotong 2000 karakter).
6. `buildPrompt` menyisipkan **system instruction** + `KONTEN_SEKOLAH` (~128 KB, plafon 220.000 karakter) + profil pengguna sebagai konteks non-instruksi.
7. `callProvider` → adapter provider. Jawaban dikembalikan `{ reply, sumber: 'provider' }`.
8. Error diklasifikasi ke `AI_ERROR_CODES`, dikembalikan dengan pesan pengunjung yang aman. `noteRuntimeResult` mencatat status ke `last_check_code`.
9. Kuota harian per fitur via `ai_daily_attempts` (atomic `INSERT IGNORE` + row lock) dan rate limit per IP.

### 1.6 Autentikasi & otorisasi

- `requireAuth` memuat sesi + `user.admin` ke `req.user` / `req.isAdmin`.
- `requireAdmin` hanya memeriksa `req.isAdmin`.
- **Belum ada permission granular.** Semua admin punya akses setara.
- `ProtectedRoute.jsx` + `AuthContext.jsx` melindungi rute `/dashboard/*` di frontend.
- Perubahan mutasi dilindungi CSRF global (`requireCsrf`).

### 1.7 Pengelolaan file

- `uploadsRouter`: gambar (magic bytes) ke bucket `content-images`; PDF PPDB ke bucket `ppdb-documents` (privat, akses berbasis pemilik/admin).
- `storage.localPath()` memvalidasi setiap segmen & memastikan path tetap di dalam `UPLOAD_ROOT` (anti path traversal).

---

## 2. Alur pengguna menggunakan chatbot

```
Pengunjung
  └─ /nexa  → StelaChat
        ├─ cek sesi (cookie httpOnly)
        ├─ bila belum: NexaPrechatForm + notifikasi privasi + checkbox persetujuan
        ├─ POST /api/ai/stela/session  → NexaUser + NexaSession + cookie
        └─ POST /api/ai/stela          → provider AI → balasan
```

- Identitas pra-chat: `nexa_users` (profil) + `nexa_sessions` (sesi 24 jam, hash token).
- Profil tidak ikut terhapus saat sesi berakhir; retensi default 365 hari (`NEXA_PROFILE_RETENTION_DAYS`).
- Sapuan sesi kedaluwarsa tiap jam (`hapusSesiNexaKedaluwarsa`).
- **Isi percakapan TIDAK disimpan sama sekali saat ini.**

---

## 3. Alur komunikasi frontend ↔ backend

| Arah | Mekanisme |
|---|---|
| Frontend → Backend | `apiClient.js` (`fetch`, `credentials: 'include'`, CSRF untuk mutasi, `VITE_API_BASE_URL`) |
| Service chatbot | `frontend/src/services/stela.js` (`cekSesiNexa`, `mulaiSesiNexa`, `tanyaStela`) |
| Service admin | satu file per domain (`nexaUserService.js`, `adminLoginHistoryService.js`, `aiSettingsService.js`, dst.) |
| Backend → Frontend | JSON `{ data, pagination }` untuk list; `{ error, code, details }` untuk error |
| Error mapping | `frontend/src/utils/apiError.js` |
| Routing | `frontend/src/App.jsx` (lazy), layout `DashboardLayout`, sidebar `DashboardSidebar` + `dummyData.adminMenu` |

Halaman admin yang sudah ada (pola acuan UI):
- `NexaUsersPage.jsx` — tabel + filter + pagination + modal detail.
- `RiwayatLoginPage.jsx` — stat cards, filter panel, tabel, detail modal, bulk delete, konfirmasi.
- `AiSettingsPage.jsx` — kartu layanan, verifikasi key, uji koneksi, daftar model.

Komponen bersama: `DataTable`, `Modal` (native `<dialog>`), `PageHeader` (judul + breadcrumb + aksi), `StatCard`, `StatusBadge`, `FormInput`, `AiModelCombobox`.

**Tidak ada pustaka chart.** Grafik di halaman lain memakai SVG/simple markup. Analitik akan memakai komponen chart SVG ringan buatan sendiri (tanpa menambah dependensi).

---

## 4. Struktur database

16 tabel aplikasi + 1 tabel internal `_prisma_migrations`. Provider Prisma: `mysql`, runtime adapter MariaDB.

| Tabel | Peran | Relevansi NEXA |
|---|---|---|
| `users` | akun (portal + admin) | admin login |
| `admins` | profil admin | otorisasi |
| `sessions` | sesi auth (hash token) | login admin |
| `auth_tokens` | verifikasi email / reset sandi | — |
| `admin_login_history` | audit login admin | pola audit acuan |
| `admin_login_history_deletions` | audit penghapusan riwayat login | pola audit penghapusan |
| `berita`, `pengumuman`, `prestasi`, `bkk`, `events`, `spmb_information` | konten | sumber data sekolah |
| `site_settings` | pengaturan situs | — |
| `ppdb`, `ppdb_drafts` | portal SPMB internal | — |
| `ai_daily_attempts` | kuota harian AI | hitungan kuota |
| `ai_provider_configs` | konfigurasi provider | sumber provider |
| `site_visitors` | statistik pengunjung | pola agregasi harian |
| `nexa_users` | profil pengguna NEXA | identitas |
| `nexa_sessions` | sesi chat NEXA | sesi |

**Yang belum ada:**
- Data percakapan / pesan.
- Riwayat penggunaan AI (hanya counter kuota harian).
- Log aktivitas/provider yang persisten.
- Dokumen sekolah untuk RAG.
- Penyimpanan vektor.
- Tabel audit khusus aktivitas admin NEXA.

**Kesimpulan database:** struktur aman dikembangkan. Tidak perlu mengganti MariaDB.

---

## 5. Sistem provider dan model AI

- Provider terdaftar: `openai`, `gemini`, `anthropic`, `deepseek`, `openrouter`, `groq`, `qwen`, `custom-openai`.
- Capability adapter: `requiresEndpoint`, `defaultEndpoint`, `supportsModelList`, `buildChatRequest`, `parseChatResponse`, `buildModelsRequest`, `parseModelsResponse`.
- **Semua adapter saat ini hanya untuk chat completion.** Tidak ada dukungan embedding.
- Metadata usage (token) dari provider belum diambil/diteruskan ke pemanggil.
- `listModels` menyaring model non-chat (`isChatModelId`).

**Konsekuensi:** KB/RAG butuh abstraksi embedding baru dan penyimpanan vektor. Provider chat dan embedding harus bisa berbeda.

---

## 6. Potensi masalah

1. **Tidak ada riwayat percakapan.** Tidak mungkin menampilkan riwayat/detail tanpa tabel baru dan integrasi jalur chat.
2. **Tidak ada log provider persisten.** Insiden (rate limit, timeout, key invalid) hanya terlihat di console dan `last_check_code`.
3. **Tidak ada analitik.** Hanya `ai_daily_attempts` (kuota), tidak ada seri harian, tingkat keberhasilan, atau topik.
4. **Konteks sekolah statis ~128 KB** disisipkan ke setiap request → boros token & tidak bisa diperbarui tanpa regenerasi file.
5. **Tidak ada RAG.** Jawaban sepenuhnya bergantung model + file konteks.
6. **Denormalisasi profil.** `nexa_sessions` menyalin nama/HP/usia dari `nexa_users`; konsisten saat dibuat, tetapi perlu dijaga saat profil berubah/hapus.
7. **Otorisasi kasar.** Belum ada permission granular untuk isi percakapan.
8. **PII dalam percakapan.** Isi pesan bisa memuat nama, sekolah, nomor HP, atau data anak di bawah umur → wajib privasi & minimisasi.
9. **Risiko N+1** bila list percakapan menarik semua pesan; harus agregasi + pagination di backend.
10. **Retensi.** Belum ada kebijakan hapus untuk data percakapan/log.

---

## 7. Risiko keamanan

| Area | Risiko | Mitigasi yang akan diterapkan |
|---|---|---|
| Endpoint publik | spam / abuse pada chat | rate limit per IP + kuota harian (sudah ada) |
| Endpoint admin | akses tanpa autentikasi | `requireAuth` + `requireAdmin` + permission NEXA |
| Isi percakapan | admin tak berwenang membaca | permission `nexa.conversations.read`, nomor HP disamarkan di daftar |
| API key provider | kebocoran | tetap terenkripsi; tidak pernah dikirim ke frontend; log menyensor secret |
| Log teknis | kebocoran PII/secret | sanitasi, tidak pernah menyimpan body percakapan, header, token |
| Unggah KB | RCE / path traversal | validasi MIME + magic bytes, batas ukuran, simpan privat, `storage.localPath` anti traversal |
| Import URL KB | SSRF | validasi skema https, tolak localhost/IP privat/link-local/metadata cloud, `redirect: 'error'`, validasi IP tujuan |
| Prompt injection dokumen | instruksi palsu dari dokumen | dokumen diperlakukan sebagai data tak tepercaya, dipisah dari system instruction, penanda instruksi dinetralkan |
| Query | SQL injection | Prisma + parameterized raw query (tidak ada string interpolation user) |
| Rate limit | endpoint admin disalahgunakan | rate limit khusus pada uji/cabut/hapus/ekspor |
| Retensi & hapus | data tersimpan selamanya | kebijakan retensi, hapus manual dengan audit log |

---

## 8. Rencana perubahan

### Keputusan arsitektur

**Vector storage: MariaDB + JSON, cosine similarity di aplikasi.**

Alasan:
- Produksi berjalan di cPanel/VPS dengan **MariaDB/MySQL** sebagai satu-satunya DB operasional. Mengganti ke PostgreSQL+pgvector atau menambah vector DB eksternal memerlukan perubahan infrastruktur, biaya, dan risiko migrasi yang tidak sepadan untuk skala Knowledge Base sekolah.
- Volume dokumen resmi sekolah kecil (puluhan dokumen, ribuan chunk), sehingga similarity di aplikasi masih cepat.
- Embedding disimpan sebagai JSON (array float ternormalisasi) di `nexa_knowledge_chunks`, dengan indeks pada `embedding_model` + `document_id`.
- Implementasi dibungkus interface `vectorStore` sehingga suatu saat dapat diganti ke vector DB lain tanpa mengubah service lain.
- Pencarian hanya di antara chunk dengan model embedding yang sama (tidak mencampur ruang vektor beda model).

**Embedding provider: abstraksi baru, terpisah dari chat.**

- Ditambahkan kapabilitas `embed` pada adapter (`defineAdapter`) untuk Gemini dan OpenAI-compatible yang mendukung.
- Fitur `embedding` ditambahkan ke `AiFeature`, memakai tabel `ai_provider_configs` yang sama (terenkripsi). Chat dan embedding dapat memakai provider/model/key berbeda.
- Bila provider embedding berubah, admin wajib re-index; sistem menandai dokumen lama agar di-reindex (WhatsApp: mencegah pencampuran vektor beda model).

**Analitik di backend.** Semua agregasi memakai SQL/Prisma di backend, bukan mengirim seluruh pesan ke browser. Zona waktu `Asia/Jakarta` disimpan sebagai kolom `day` (tengah malam UTC tanggal Jakarta) mengikuti pola `site_visitors`/`ai_daily_attempts`.

**Privasi.** Notifikasi privasi + masa retensi ditampilkan sebelum percakapan disimpan. Daftar percakapan menyamarkan nomor HP. Log teknis tidak memuat isi percakapan. Endpoint percakapan publik tidak dibuat.

### Fase

| Fase | Isi |
|---|---|
| 0 | Audit (dokumen ini) |
| 1 | Schema + migration + repository/service + middleware permission + audit log |
| 2 | Integrasi penyimpanan sesi/pesan NEXA + halaman riwayat & detail + privasi |
| 3 | Log provider persisten + klasifikasi error + halaman log + status layanan |
| 4 | Event tracking + agregasi + grafik + ekspor analitik |
| 5 | KB: upload/extraction/chunking/embedding/retrieval + integrasi RAG + pengelolaan dokumen |
| 6 | QA, keamanan, performa, migration, build, dokumentasi |

---

## 9. Daftar file yang akan dibuat atau dimodifikasi

### Baru — backend
- `backend/prisma/migrations/20261202000000_nexa_ai_management/migration.sql`
- `backend/src/services/nexa/conversationService.js`
- `backend/src/services/nexa/aiLogService.js`
- `backend/src/services/nexa/analyticsService.js`
- `backend/src/services/nexa/knowledgeDocumentService.js`
- `backend/src/services/nexa/contentExtraction.js`
- `backend/src/services/nexa/chunking.js`
- `backend/src/services/nexa/embeddingProvider.js`
- `backend/src/services/nexa/vectorStore.js`
- `backend/src/services/nexa/topicClassifier.js`
- `backend/src/services/nexa/auditService.js`
- `backend/src/services/nexa/csv.js`
- `backend/src/routes/nexaAdmin.js`
- `backend/src/middleware/nexaPermission.js`
- `backend/tests/nexa-conversations.test.js`
- `backend/tests/nexa-analytics.test.js`
- `backend/tests/nexa-knowledge.test.js`
- `backend/tests/nexa-ai-logs.test.js`

### Baru — frontend
- `frontend/src/services/nexaConversationService.js`
- `frontend/src/services/nexaAnalyticsService.js`
- `frontend/src/services/nexaKnowledgeService.js`
- `frontend/src/services/nexaLogService.js`
- `frontend/src/pages/admin/nexa/percakapan/NexaConversationsPage.jsx`
- `frontend/src/pages/admin/nexa/percakapan/NexaConversationDetail.jsx`
- `frontend/src/pages/admin/nexa/analitik/NexaAnalyticsPage.jsx`
- `frontend/src/pages/admin/nexa/knowledge/NexaKnowledgePage.jsx`
- `frontend/src/pages/admin/nexa/log/NexaLogPage.jsx`
- `frontend/src/components/dashboard/charts/*` (chart SVG ringan)
- `frontend/src/utils/nexaFormat.js`

### Dokumentasi baru
- `docs/NEXA_AI_ARCHITECTURE.md`
- `docs/NEXA_CONVERSATION_HISTORY.md`
- `docs/NEXA_AI_ANALYTICS.md`
- `docs/NEXA_KNOWLEDGE_BASE.md`
- `docs/NEXA_AI_LOGGING.md`
- `docs/NEXA_AI_DEPLOYMENT.md`

### Dimodifikasi
- `backend/prisma/schema.prisma` (model baru, enum, kolom `admins.nexa_permissions`)
- `backend/src/routes/ai.js` (simpan percakapan, log, usage, RAG)
- `backend/src/services/aiProvider.js`, `aiProviderShared.js`, adapter Gemini/OpenAI (metadata usage + embedding)
- `backend/src/services/aiErrors.js` (kode error embedding/retrieval)
- `backend/src/app.js` (mount router admin NEXA)
- `backend/.env.example` (variabel KB/retensi)
- `frontend/src/App.jsx` (rute baru)
- `frontend/src/data/dummyData.js` (menu induk Manajemen AI)
- `frontend/src/components/dashboard/DashboardSidebar.jsx` (ikon menu)
- `frontend/src/components/stela/NexaPrechatForm.jsx` (notifikasi privasi & retensi)

---

## 10. Kesimpulan audit

1. NEXA berjalan di atas Express + Prisma + MariaDB dengan abstraksi provider yang rapi dan aman; tidak perlu membuat sistem chatbot baru.
2. Empat modul yang diminta belum ada dan harus dibangun dengan menambah tabel baru + integrasi di jalur chat yang sudah ada.
3. Perubahan paling aman: tambah tabel, bukan ubah/hapus data lama; migration aditif; API key tetap terenkripsi.
4. RAG akan memakai MariaDB (JSON embedding + cosine di aplikasi) agar tidak memaksa migrasi database; dibungkus interface agar bisa diganti nanti.
5. Semua endpoint admin baru wajib di belakang `requireAuth` + `requireAdmin` + permission NEXA.

---

## 11. Komponen legacy — empat modul Manajemen AI NEXA dihapus

Empat modul administrasi NEXA (Riwayat Percakapan, Analitik Penggunaan AI,
Knowledge Base AI, Log Aktivitas AI) dihapus dari Dashboard Admin. Chatbot NEXA
publik dan seluruh jalur recording tetap berjalan; hanya UI/rute/endpoint admin
yang dihapus.

### Kode yang dihapus
- Frontend: rute `/dashboard/nexa/{percakapan,analitik,knowledge,log}`, halaman
  di `frontend/src/pages/admin/nexa/`, dan service `nexaConversationService.js`,
  `nexaAnalyticsService.js`, `nexaLogService.js`.
- Backend: `backend/src/routes/nexaAdmin.js`, `backend/src/middleware/nexaPermission.js`,
  dan fungsi baca/hapus admin di `conversationService.js`, `analyticsService.js`,
  `aiLogService.js`. `auditService.js` (hanya dipakai modul ini) juga dihapus.

### Kode yang SENGAJA dipertahankan
- Chat publik: `ensureConversation`, `appendMessage`, `recordUsageEvent`,
  `recordProviderLog`, `topicClassifier`, endpoint `/api/ai`.
- `NexaUsersPage` + menu "Data Pengguna NEXA" (`/api/admin/nexa-users`).
- Menu "Pengaturan AI", konfigurasi provider, API key terenkripsi, dan runtime AI.

### Database & data historis (TIDAK diubah)
- Migration `20261202000000_nexa_ai_management` TIDAK dihapus.
- Kolom `admins.nexa_permissions` tetap ada di schema (legacy, tanpa pembaca).
- Tabel `nexa_conversations`, `nexa_messages`, `nexa_usage_events`,
  `nexa_provider_logs`, `nexa_audit_logs` tetap ada. Jalur chat publik masih
  menulis ke `nexa_conversations`, `nexa_messages`, `nexa_usage_events`, dan
  `nexa_provider_logs`.
- Baris `nexa_audit_logs` menjadi data historis tanpa penulis baru. Penghapusan
  data/tabel memerlukan audit dan migrasi terpisah, di luar perubahan ini.

---

## 12. Pembaruan: Knowledge Management dibangun ulang (aditif)

Modul **Knowledge Management** dibangun kembali di atas skema yang sudah ada
(`nexa_knowledge_documents`, `nexa_knowledge_chunks`, `nexa_ai_settings`),
bukan menambah tabel baru. Yang berubah:

- **Route baru** `backend/src/routes/nexaKnowledge.js`, dipasang di
  `/api/admin/nexa-knowledge` (`requireAuth` + `requireAdmin` + `requireNexaPermission`).
- **Middleware izin dikembalikan** `backend/src/middleware/nexaPermission.js`
  kini benar-benar dibaca: `NULL` = akses penuh (kompatibilitas admin lama),
  array = allow-list. Izin: `nexa.users.read`, `nexa.users.delete`,
  `nexa.knowledge.read`, `nexa.knowledge.manage`, `nexa.knowledge.delete`.
- **Service baru** di `backend/src/services/nexa/`: `contentExtraction.js`
  (PDF/MD/TXT/DOC/DOCX, validasi signature + batas zip-bomb), `chunking.js`,
  `embeddingProvider.js` (fitur `embedding` terpisah), `vectorStore.js`
  (cosine in-app + tabel `nexa_knowledge_chunks`), `knowledgeService.js`
  (pengaturan RAG + orkestrasi indexing).
- **Chat publik** `POST /api/ai/stela` kini mengintegrasikan retrieval RAG bila
  RAG aktif dan provider embedding sehat; kegagalan retrieval jatuh ke konteks
  kanonik tanpa mengklaim sumber palsu.
- **Menu sidebar** dikelompokkan di bawah **Menu AI**: Data Pengguna NEXA,
  Pengaturan AI, Knowledge Management (`/dashboard/knowledge-nexa`). Rute lama
  `/dashboard/data-pengguna-nexa` dan `/dashboard/pengaturan-ai` tidak berubah.
- **Migrasi aditif** `20261204000000_nexa_knowledge_review_workflow`: memperluas
  enum status + kolom metadata review. Tidak ada tabel/kolom yang dihapus.

Modul Riwayat Percakapan, Analitik, dan Log Aktivitas **tetap tidak** diaktifkan
kembali pada perubahan ini; hanya Knowledge Management dan izinnya.

Lihat `docs/NEXA_KNOWLEDGE_MANAGEMENT.md` dan `docs/NEXA_RAG_ARCHITECTURE.md`.
