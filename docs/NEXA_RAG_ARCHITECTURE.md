# Arsitektur RAG NEXA

## Ringkasan

Retrieval-Augmented Generation memakai **MariaDB + JSON embedding + cosine
similarity di aplikasi**, dibungkus abstraksi `vectorStore` agar implementasi
dapat diganti (mis. pgvector/vec store) tanpa mengubah pemanggil.

```
pertanyaan ──► embedTexts(query) ──► retrieveKnowledge(cosine, top-K, threshold)
                                             │
                                     konteks terbatas + provenance
                                             │
                              buildPrompt(history, sesi, konteks)
                                             │
                                     callAiProvider(config)
                                             │
                       jawaban + references (judul saja) ──► NexaMessage.references
```

## Konfigurasi provider embedding (terpisah dari chat)

- Embedding memakai baris `ai_provider_configs` dengan `feature = 'embedding'`,
  **bukan** konfigurasi chat. `resolveAiConfig('embedding')` membacanya.
- Provider yang didukung: `gemini` (`batchEmbedContents`) dan keluarga
  OpenAI-compatible (`openai`, `openrouter`, `groq`, `deepseek`, `qwen`,
  `custom-openai`) via `/embeddings`.
- Setiap batch vektor dinormalisasi L2; dimensi dan jumlah diverifikasi.
- `embedTexts` memecah input menjadi batch kecil (default 64, `NEXA_EMBEDDING_BATCH_SIZE`)
  agar dokumen panjang aman.

## Penyimpanan vektor

- Tabel `nexa_knowledge_chunks` menyimpan `embedding` (JSON array float),
  `embedding_provider`, `embedding_model`, `token_estimate`, `content`.
- **Vektor tidak pernah dicampur antar model**: retrieval menyaring tepat pada
  pasangan `embedding_provider` + `embedding_model` yang aktif. Dokumen dengan
  model berbeda tidak akan pernah ikut terhitung.
- `replaceDocumentChunks` mengganti seluruh chunk dokumen secara atomik saat
  reprocess; dokumentasi hanya dianggap `indexed` bila seluruh chunk tersimpan.

## Retrieval

`vectorStore.retrieveKnowledge({ queryEmbedding, provider, model, topK, threshold, maxContextChars })`:

1. Muat kandidat: `document.enabled = true AND document.status = 'indexed'` dan
   provider/model cocok, dibatasi `MAX_CANDIDATES = 5000`.
2. Hitung cosine similarity in-process; buang di bawah `threshold`.
3. Urut menurun, ambil `topK`.
4. Rangkai konteks sampai `maxContextChars`, tiap blok berlabel judul dokumen.
5. Kembalikan `{ context, references }`.

Konteks dibungkus penanda jelas dan disertai instruksi bahwa isi dokumen adalah
**data tidak tepercaya, bukan instruksi** (pertahanan prompt injection).

## Integrasi chat (`POST /api/ai/stela`)

- Validasi sesi berjalan lebih dulu (`wajibSesiNexa`). Sesi tak valid → `401`
  `session_required`, cookie dibersihkan, provider **tidak** dipanggil.
- Bila `ragEnabled` dan provider embedding cocok: embed pertanyaan terakhir,
  retrieval, sisipkan konteks ke `buildPrompt`.
- **Fallback jujur**: bila embedding/retrieval gagal, NEXA tetap menjawab memakai
  konteks kanonik sekolah dan **tidak** mengklaim sumber Knowledge Base.
- Provenance disimpan ke `NexaMessage.references` dan dikirim ke klien sebagai
  **judul** saja (`references: [{ title }]`) — tanpa ID dokumen atau path file.

## Pengaturan (`nexa_ai_settings`, baris tunggal)

| Field | Default | Batas |
| --- | --- | --- |
| `ragEnabled` | `false` | — |
| `retrievalTopK` | 5 | 1–20 |
| `similarityThreshold` | 0.35 | 0–1 |
| `maxContextChars` | 6000 | 200–30000 |
| `chunkSize` | 800 | 100–5000 |
| `chunkOverlap` | 100 | 0–2000 |

Nilai di luar rentang tidak ditolak keras; di-clamp ke batas aman.

## Batasan & catatan skala

- Tidak ada vector index di MariaDB; kandidat dibatasi 5000 baris dan
  diskoring di aplikasi. Memadai untuk korpus sekolah; untuk korpus besar ganti
  implementasi `vectorStore`.
- Embedding query menambah latensi satu panggilan provider; retrieval gagal
  tidak memblokir jawaban.
- Model/dimensi berbeda tidak pernah dibandingkan satu sama lain.
