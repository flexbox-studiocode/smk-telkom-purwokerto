import { prisma } from '../../db.js';
import { cosineSimilarity } from './embeddingProvider.js';

// Batas kandidat yang dimuat dari DB sebelum scoring. Cukup besar untuk korpus
// sekolah (puluhan dokumen × puluhan chunk = ribuan baris) namun tidak
// membebani mesin dengan dokumen perusahaan berskala besar.
const MAX_CANDIDATES = 5000;

// Prolog/epilog yang jelas memisahkan konteks RAG dari instruksi sistem dan
// menandai provenance tanpa mengekspos ID atau path. Teks dibatasi pendek
// supaya tidak menghabiskan konteks.
const RAG_PROLOGUE = '\n[Dokumen yang diambil dari Knowledge Base]:\n';
const RAG_EPILOGUE = '\n[/Dokumen]\n';

/**
 * Mengganti semua chunk sebuah dokumen. Dipakai saat dokumen di-reprocess atau
 * ketika admin mengaktifkan indexing. ID unik dijamin oleh UNIQUE(documentId, chunkIndex).
 */
export async function replaceDocumentChunks(documentId, chunksWithEmbeddings) {
  return prisma.$transaction([
    prisma.nexaKnowledgeChunk.deleteMany({ where: { documentId } }),
    prisma.nexaKnowledgeChunk.createMany({
      data: chunksWithEmbeddings.map((c) => ({
        documentId,
        chunkIndex: c.chunkIndex,
        content: c.content,
        embedding: c.embedding,
        embeddingProvider: c.embeddingProvider,
        embeddingModel: c.embeddingModel,
        tokenEstimate: c.tokenEstimate ?? null,
      })),
    }),
  ]);
}

/**
 * Mencari dokumen paling relevan terhadap `queryEmbedding` (vektor L2-normalized).
 *
 * Pengaturan: topK, threshold, maxContextChars, dan filter pada provider/model
 * yang aktif saat indexing. archived/inactive/documents excluded. Mengembalikan
 * { context, references } untuk disisipkan ke prompt.
 */
export async function retrieveKnowledge({
  queryEmbedding,
  provider,
  model,
  topK = 5,
  threshold = 0.35,
  maxContextChars = 6000,
}) {
  const candidates = await prisma.nexaKnowledgeChunk.findMany({
    where: {
      embeddingProvider: String(provider || ''),
      embeddingModel: String(model || ''),
      document: { enabled: true, status: 'indexed' },
    },
    include: { document: { select: { id: true, title: true } } },
    take: MAX_CANDIDATES,
  });
  if (!candidates.length) return { context: '', references: [] };

  // Hitung cosine similarity secara in-process.
  const scored = candidates
    .map((chunk) => {
      const sim = cosineSimilarity(Array.isArray(queryEmbedding) ? queryEmbedding : [], chunk.embedding);
      return { chunk, sim };
    })
    .filter(({ sim }) => sim >= threshold)
    .sort((a, b) => b.sim - a.sim)
    .slice(0, Math.max(1, Number(topK) || 5));

  const references = [];
  let totalChars = 0;
  const selectedChunks = [];
  for (const { chunk, sim } of scored) {
    const excerpt = String(chunk.content).slice(0, 400);
    if (totalChars + excerpt.length > maxContextChars) break;
    selectedChunks.push({ ...chunk, sim });
    references.push({
      documentId: chunk.document.id,
      title: chunk.document.title,
      chunkId: chunk.id,
      score: sim,
    });
    totalChars += excerpt.length;
  }

  const context = selectedChunks
    .map((c) => `[${c.document.title}] ${c.content}`)
    .join('\n\n');

  return {
    context: context ? `${RAG_PROLOGUE}${context}${RAG_EPILOGUE}` : '',
    references,
  };
}
