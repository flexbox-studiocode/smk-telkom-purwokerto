import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import argon2 from 'argon2';
import { app } from '../src/app.js';
import { prisma, closeDatabase } from '../src/db.js';
import { chunkKnowledgeText } from '../src/services/nexa/chunking.js';
import { extractKnowledgeText } from '../src/services/nexa/contentExtraction.js';
import { cosineSimilarity } from '../src/services/nexa/embeddingProvider.js';

const PREFIX = 'nexa-km-';
const PASSWORD = 'Test-Password-12345';
const ADMIN_EMAIL = `${PREFIX}admin@example.test`;
const READONLY_EMAIL = `${PREFIX}readonly@example.test`;
let server; let baseUrl; let admin; let readonly;

function client() {
  const jar = new Map();
  return { async request(path, { method = 'GET', body } = {}) {
    const headers = {};
    if (body && !(body instanceof FormData)) headers['content-type'] = 'application/json';
    if (method !== 'GET' && jar.get('csrf_token')) headers['x-csrf-token'] = jar.get('csrf_token');
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; '); if (cookie) headers.cookie = cookie;
    const res = await fetch(baseUrl + path, { method, headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
    for (const raw of res.headers.getSetCookie?.() ?? []) { const [pair] = raw.split(';'); const i = pair.indexOf('='); const k = pair.slice(0, i); const v = pair.slice(i + 1); if (!v || /Max-Age=0/i.test(raw)) jar.delete(k); else jar.set(k, v); }
    const text = await res.text(); let parsed = null; try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; } return { status: res.status, body: parsed };
  } };
}
async function login(email) { const c = client(); await c.request('/api/auth/csrf'); assert.equal((await c.request('/api/auth/login', { method: 'POST', body: { email, password: PASSWORD } })).status, 200); return c; }
const form = (name, content, type = 'text/plain') => { const fd = new FormData(); fd.append('file', new Blob([content], { type }), name); return fd; };

before(async () => {
  server = app.listen(0); await new Promise((r) => server.once('listening', r)); baseUrl = `http://127.0.0.1:${server.address().port}`;
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.user.create({ data: { email: ADMIN_EMAIL, passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }), emailVerified: new Date(), role: 'admin', admin: { create: { nama: 'KM Admin' } } } });
  await prisma.user.create({ data: { email: READONLY_EMAIL, passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }), emailVerified: new Date(), role: 'admin', admin: { create: { nama: 'KM Readonly', nexaPermissions: ['nexa.users.read'] } } } });
  admin = await login(ADMIN_EMAIL); readonly = await login(READONLY_EMAIL);
});
after(async () => {
  await prisma.nexaKnowledgeDocument.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await new Promise((r) => server.close(r)); await closeDatabase();
});

test('chunking deterministik, tidak memotong kata, tanpa duplikat', () => {
  const text = Array.from({ length: 40 }, (_, i) => `Paragraf ${i} berisi kalimat tentang sekolah.`).join('\n\n');
  const a = chunkKnowledgeText(text, { size: 200, overlap: 40 });
  const b = chunkKnowledgeText(text, { size: 200, overlap: 40 });
  assert.deepEqual(a, b);
  assert.ok(a.length > 1);
  for (const chunk of a) assert.match(chunk.content, /^(Paragraf|berisi|tentang|sekolah|kalimat)/, 'chunk dimulai di batas kata');
  for (const chunk of a) assert.ok(chunk.content.trim().split(/\s+/).every(Boolean), 'tidak ada potongan kata');
  assert.equal(new Set(a.map((c) => c.content)).size, a.length);
});

test('cosine menolak dimensi berbeda dan nilai non-finite', () => {
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [1]), -1);
  assert.equal(cosineSimilarity([1, Infinity], [1, 0]), -1);
});

test('ekstraksi txt, markdown, dan penolakan format/signature', async () => {
  assert.match((await extractKnowledgeText({ fileName: 'a.txt', buffer: Buffer.from('Halo sekolah') })).text, /Halo sekolah/);
  assert.match((await extractKnowledgeText({ fileName: 'a.md', buffer: Buffer.from('# Judul\n\nIsi') })).text, /# Judul/);
  await assert.rejects(() => extractKnowledgeText({ fileName: 'a.exe', buffer: Buffer.from('x') }), /tidak didukung/);
  await assert.rejects(() => extractKnowledgeText({ fileName: 'a.pdf', buffer: Buffer.from('bukan pdf') }), /Signature PDF/);
});

test('akses knowledge memerlukan autentikasi dan izin', async () => {
  const tamu = client(); await tamu.request('/api/auth/csrf');
  assert.equal((await tamu.request('/api/admin/nexa-knowledge')).status, 401);
  assert.equal((await readonly.request('/api/admin/nexa-knowledge')).status, 403, 'izin read saja tidak cukup untuk membaca knowledge');
  assert.equal((await admin.request('/api/admin/nexa-knowledge')).status, 200);
});

test('unggah TXT menunggu review, preview tersedia, arsip dan hapus berjalan', async () => {
  const res = await admin.request('/api/admin/nexa-knowledge', { method: 'POST', body: form(`${PREFIX}sejarah.txt`, 'SMK Telkom Purwokerto berdiri pada tanggal 30 Januari 1993.') });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.data.enabled, false, 'dokumen belum aktif sebelum review');
  assert.equal(res.body.data.status, 'ready_for_review', 'menunggu persetujuan admin');
  assert.ok(!('fileKey' in res.body.data), 'fileKey tidak pernah dikirim ke klien');
  const id = res.body.data.id;

  const preview = await admin.request(`/api/admin/nexa-knowledge/${id}/preview`);
  assert.equal(preview.status, 200, JSON.stringify(preview.body));
  assert.match(preview.body.data.preview, /30 Januari 1993/);
  assert.equal(preview.body.data.preview.includes('fileKey'), false);

  const arsip = await admin.request(`/api/admin/nexa-knowledge/${id}/archive`, { method: 'PATCH', body: {} });
  assert.equal(arsip.body.data.status, 'archived');
  assert.equal(arsip.body.data.enabled, false, 'dokumen arsip keluar dari retrieval');

  const hapus = await admin.request(`/api/admin/nexa-knowledge/${id}`, { method: 'DELETE' });
  assert.equal(hapus.status, 200);
  assert.equal(await prisma.nexaKnowledgeDocument.findUnique({ where: { id } }), null);
});

test('dokumen yang belum direview tidak pernah dipakai retrieval', async () => {
  const res = await admin.request('/api/admin/nexa-knowledge', { method: 'POST', body: form(`${PREFIX}belum-review.txt`, 'Materi PPDB gelombang kedua dibuka Mei.') });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const id = res.body.data.id;
  const chunks = await prisma.nexaKnowledgeChunk.count({ where: { documentId: id } });
  assert.equal(chunks, 0, 'chunk hanya dibuat saat indexing disetujui');
  // Nilai signifikan: retrieval menyaring enabled=true DAN status='indexed'.
  const retrieveable = await prisma.nexaKnowledgeDocument.count({ where: { id, enabled: true, status: 'indexed' } });
  assert.equal(retrieveable, 0);
  await admin.request(`/api/admin/nexa-knowledge/${id}`, { method: 'DELETE' });
});

test('indexing tanpa konfigurasi embedding gagal dengan status failed, bukan palsu terindeks', async () => {
  const res = await admin.request('/api/admin/nexa-knowledge', { method: 'POST', body: form(`${PREFIX}index.txt`, 'Informasi beasiswa prestasi akademik.') });
  const id = res.body.data.id;
  await admin.request('/api/admin/nexa-knowledge/settings', { method: 'PATCH', body: { ragEnabled: false } });
  // Konfigurasi embedding tidak tersedia pada lingkungan uji: status harus failed.
  const idx = await admin.request(`/api/admin/nexa-knowledge/${id}/index`, { method: 'POST', body: {} });
  assert.equal(idx.status >= 400, true, 'indexing gagal tanpa provider embedding');
  const row = await prisma.nexaKnowledgeDocument.findUnique({ where: { id } });
  assert.equal(row.status, 'failed');
  assert.equal(row.enabled, false);
  await admin.request(`/api/admin/nexa-knowledge/${id}`, { method: 'DELETE' });
});

test('pengaturan RAG divalidasi dan dibatasi rentangnya', async () => {
  const res = await admin.request('/api/admin/nexa-knowledge/settings', { method: 'PATCH', body: { retrievalTopK: 500, similarityThreshold: 0.5, maxContextChars: 4000 } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.retrievalTopK, 20, 'topK dibatasi maksimum 20');
  assert.equal(res.body.data.similarityThreshold, 0.5);
  const baca = await admin.request('/api/admin/nexa-knowledge/settings');
  assert.equal(baca.body.data.maxContextChars, 4000);
});

test('unggah DOC dan DOCX dengan signature palsu ditolak', async () => {
  const doc = await admin.request('/api/admin/nexa-knowledge', { method: 'POST', body: form(`${PREFIX}palsu.doc`, 'bukan file OLE') });
  assert.equal(doc.status, 400);
  const docx = await admin.request('/api/admin/nexa-knowledge', { method: 'POST', body: form(`${PREFIX}palsu.docx`, 'bukan file zip') });
  assert.equal(docx.status, 400);
});

test('unggah format tidak didukung ditolak', async () => {
  const res = await admin.request('/api/admin/nexa-knowledge', { method: 'POST', body: form(`${PREFIX}trojan.exe`, 'MZ...') });
  assert.equal(res.status, 400);
});

test('arsip dokumen tidak ditemukan mengembalikan 404', async () => {
  assert.equal((await admin.request('/api/admin/nexa-knowledge/00000000-0000-4000-8000-000000000000/archive', { method: 'PATCH', body: {} })).status, 404);
});
