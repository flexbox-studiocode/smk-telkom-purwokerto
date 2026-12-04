import { resolveAiConfig } from '../aiRuntimeConfig.js';
import { AiProviderError, AI_ERROR_CODES } from '../aiErrors.js';
import { geminiModelPath } from '../aiProviders/gemini.js';

// Embedding is a separate feature row in ai_provider_configs. Chat providers are
// never reused implicitly: a provider must expose a compatible embedding API.
const EMBEDDING_TIMEOUT_MS = Number(process.env.NEXA_EMBEDDING_TIMEOUT_MS || 20000);
// Provider embedding endpoints limit inputs per request (Gemini 100, OpenAI 2048).
// Keep a conservative shared ceiling so indexing large documents stays reliable.
const EMBEDDING_BATCH_SIZE = Math.max(1, Math.min(100, Number(process.env.NEXA_EMBEDDING_BATCH_SIZE || 64)));
const OPENAI_COMPATIBLE_PROVIDERS = new Set(['openai', 'openrouter', 'groq', 'deepseek', 'qwen', 'custom-openai']);

function normalizeVector(values) {
  const vector = Array.isArray(values) ? values.map(Number) : [];
  if (!vector.length || vector.some((value) => !Number.isFinite(value))) throw new AiProviderError(AI_ERROR_CODES.INVALID_PROVIDER_RESPONSE, { reason: 'invalid_embedding' });
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (!norm) throw new AiProviderError(AI_ERROR_CODES.INVALID_PROVIDER_RESPONSE, { reason: 'zero_embedding' });
  return vector.map((value) => value / norm);
}

function endpoint(provider, base, suffix) {
  const trimmed = String(base || '').replace(/\/$/, '');
  return provider === 'gemini' ? `${trimmed}/${suffix}` : `${trimmed}${suffix}`;
}

// Satu permintaan embedding untuk sekumpulan teks. Dimensi diverifikasi agar
// vektor dari model berbeda tidak pernah tercampur.
async function embedBatch(config, input) {
  const provider = String(config.provider || '');
  let request;
  if (provider === 'gemini') {
    request = {
      url: endpoint(provider, config.endpoint, `${geminiModelPath(config.model)}:batchEmbedContents`),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': config.apiKey },
      body: { requests: input.map((text) => ({ model: `models/${geminiModelPath(config.model)}`, content: { parts: [{ text }] } })) },
    };
  } else if (OPENAI_COMPATIBLE_PROVIDERS.has(provider)) {
    request = {
      url: endpoint(provider, config.endpoint, '/embeddings'),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
      body: { model: config.model, input },
    };
  } else {
    throw new AiProviderError(AI_ERROR_CODES.EMBEDDING_UNSUPPORTED, { provider, model: config.model });
  }
  let response;
  try {
    response = await fetch(request.url, { method: 'POST', headers: request.headers, body: JSON.stringify(request.body), redirect: 'error', signal: AbortSignal.timeout(EMBEDDING_TIMEOUT_MS) });
  } catch (error) {
    throw new AiProviderError(AI_ERROR_CODES.PROVIDER_TIMEOUT, { provider, model: config.model, detail: error?.message });
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new AiProviderError(AI_ERROR_CODES.PROVIDER_UNAVAILABLE, { provider, model: config.model, status: response.status, detail: data?.error?.message });
  const raw = provider === 'gemini' ? data?.embeddings?.map((entry) => entry?.values) : data?.data?.map((entry) => entry?.embedding);
  if (!Array.isArray(raw) || raw.length !== input.length) throw new AiProviderError(AI_ERROR_CODES.INVALID_PROVIDER_RESPONSE, { provider, model: config.model, reason: 'embedding_count_mismatch' });
  const vectors = raw.map(normalizeVector);
  const dimension = vectors[0].length;
  if (vectors.some((vector) => vector.length !== dimension)) throw new AiProviderError(AI_ERROR_CODES.INVALID_PROVIDER_RESPONSE, { provider, model: config.model, reason: 'embedding_dimension_mismatch' });
  return { vectors, provider, model: config.model, dimension };
}

/**
 * Menghitung embedding untuk sekumpulan teks memakai konfigurasi fitur
 * `embedding` yang terpisah dari chat. Semua vektor dinormalisasi L2. Input
 * dipecah menjadi batch kecil agar dokumen panjang tetap aman.
 */
export async function embedTexts(texts) {
  const input = (Array.isArray(texts) ? texts : []).map((text) => String(text || '').trim()).filter(Boolean);
  if (!input.length) return { vectors: [], provider: null, model: null, dimension: 0 };
  const config = await resolveAiConfig('embedding');
  if (!config || config.disabled) throw new AiProviderError(AI_ERROR_CODES.CONFIG_DISABLED, { provider: config?.provider, model: config?.model });
  if (config.error) throw new AiProviderError(AI_ERROR_CODES.DECRYPTION_FAILED, { provider: config.provider, model: config.model });
  if (!config.apiKey) throw new AiProviderError(AI_ERROR_CODES.CREDENTIAL_MISSING, { provider: config.provider, model: config.model });
  const vectors = [];
  let dimension = 0;
  let provider = config.provider;
  let model = config.model;
  for (let i = 0; i < input.length; i += EMBEDDING_BATCH_SIZE) {
    const result = await embedBatch(config, input.slice(i, i + EMBEDDING_BATCH_SIZE));
    if (dimension && result.dimension !== dimension) throw new AiProviderError(AI_ERROR_CODES.INVALID_PROVIDER_RESPONSE, { provider, model, reason: 'embedding_dimension_mismatch' });
    dimension = result.dimension;
    provider = result.provider;
    model = result.model;
    vectors.push(...result.vectors);
  }
  return { vectors, provider, model, dimension };
}

// Cosine similarity. Vektor sudah L2-normalized saat disimpan/dihitung, tetapi
// rumus tetap menghitung norma agar aman terhadap data lama.
export function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length) return -1;
  let dot = 0; let na = 0; let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = Number(a[i]); const y = Number(b[i]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
    dot += x * y; na += x * x; nb += y * y;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : -1;
}
