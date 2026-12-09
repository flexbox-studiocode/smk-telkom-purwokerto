// Tes integrasi endpoint agregasi dashboard admin & pencarian lintas konten.
//
// Fokus:
// 1. `/api/admin/dashboard` mengembalikan hitungan nyata (bukan hardcoded) yang
//    berubah saat fixture dibuat/dihapus, dan mempertahankan field lama.
// 2. `/api/admin/search` dibatasi untuk admin, memvalidasi `q`, membatasi
//    jumlah hasil per kategori, dan mengarahkan ke rute halaman yang benar.
//
// Fixture memakai prefix unik dan dibersihkan di before/after, jadi suite aman
// dijalankan berulang pada database lokal.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import argon2 from 'argon2';

process.env.UPLOAD_ROOT = process.env.UPLOAD_ROOT_TEST || path.join(os.tmpdir(), 'smk-admin-dashboard-test-uploads');

const { app } = await import('../src/app.js');
const { prisma, closeDatabase } = await import('../src/db.js');

const PREFIX = 'admindashtest-';
const PASSWORD = 'Test-Password-12345';
const ADMIN_EMAIL = `${PREFIX}admin@example.test`;
const USER_EMAIL = `${PREFIX}user@example.test`;

let server;
let baseUrl;

function makeClient() {
  const jar = new Map();
  return {
    async request(path_, options = {}) {
      const headers = { ...(options.headers || {}) };
      if (options.body && typeof options.body === 'string' && !headers['content-type']) headers['content-type'] = 'application/json';
      const csrf = jar.get('csrf_token');
      if (options.method && !['GET', 'HEAD'].includes(options.method) && csrf) headers['x-csrf-token'] = csrf;
      const cookie = [...jar.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
      if (cookie) headers.cookie = cookie;
      const res = await fetch(baseUrl + path_, { ...options, headers });
      for (const raw of res.headers.getSetCookie?.() ?? []) {
        const [pair] = raw.split(';');
        const [key, value] = pair.split('=');
        if (value === '' || /Max-Age=0/i.test(raw)) jar.delete(key);
        else jar.set(key, value);
      }
      const text = await res.text();
      let body = null;
      try { body = text ? JSON.parse(text) : null; } catch { body = null; }
      return { status: res.status, body, text };
    },
  };
}

async function login(client, email) {
  await client.request('/api/auth/csrf');
  return client.request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: PASSWORD }) });
}

async function cleanup() {
  await prisma.berita.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.event.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

let admin;
let biasa;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  await cleanup();
  const passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id });
  await prisma.user.create({
    data: { email: ADMIN_EMAIL, passwordHash, emailVerified: new Date(), role: 'admin', admin: { create: { nama: 'Test Admin Dashboard' } } },
  });
  await prisma.user.create({
    data: { email: USER_EMAIL, passwordHash, emailVerified: new Date(), role: 'user' },
  });
  admin = makeClient();
  const res = await login(admin, ADMIN_EMAIL);
  assert.equal(res.status, 200, res.text);
  biasa = makeClient();
  const resUser = await login(biasa, USER_EMAIL);
  assert.equal(resUser.status, 200, resUser.text);
});

after(async () => {
  await cleanup();
  await new Promise((resolve) => server.close(resolve));
  await closeDatabase();
});

test('dashboard menolak pengunjung tanpa sesi admin', async () => {
  const anonim = makeClient();
  assert.equal((await anonim.request('/api/admin/dashboard')).status, 401);
  assert.equal((await anonim.request('/api/admin/search?q=uji')).status, 401);
  assert.equal((await biasa.request('/api/admin/dashboard')).status, 403);
  assert.equal((await biasa.request('/api/admin/search?q=uji')).status, 403);
});

test('dashboard mengembalikan struktur hitungan dan daftar terbaru', async () => {
  const res = await admin.request('/api/admin/dashboard');
  assert.equal(res.status, 200, res.text);
  const { counts, recentBerita, recentPengumuman, recentPpdb, upcomingEvents } = res.body;
  for (const key of ['berita', 'pengumuman', 'prestasi', 'bkk', 'bkkAktif', 'ppdb', 'event', 'hallOfFame', 'studentProject', 'wordpress']) {
    assert.equal(typeof counts[key], 'number', `counts.${key} harus angka`);
    assert.ok(counts[key] >= 0, `counts.${key} tidak boleh negatif`);
  }
  for (const key of ['berita', 'pengumuman', 'prestasi', 'event', 'hallOfFame', 'studentProject']) {
    assert.equal(typeof counts.drafts[key], 'number', `counts.drafts.${key} harus angka`);
  }
  assert.equal(typeof counts.wordpressPending, 'number');
  assert.equal(typeof counts.wordpressReady, 'number');
  assert.ok(Array.isArray(recentBerita));
  assert.ok(Array.isArray(recentPengumuman));
  assert.ok(Array.isArray(recentPpdb));
  assert.ok(Array.isArray(upcomingEvents));
  assert.ok(recentBerita.length <= 5);
  assert.ok(upcomingEvents.length <= 5);
  // Field lama tetap ada supaya konsumen lama tidak rusak.
  assert.ok('recentPpdb' in res.body);
});

test('hitungan dashboard mengikuti data nyata, bukan angka hardcoded', async () => {
  const sebelum = (await admin.request('/api/admin/dashboard')).body.counts;
  await prisma.berita.create({
    data: {
      judul: `${PREFIX}Berita Uji Dashboard`,
      slug: `${PREFIX}berita-uji-dashboard`,
      konten: '<p>Isi berita uji.</p>',
      status: 'draft',
      penulis: 'Tim Uji',
    },
  });
  const sesudah = (await admin.request('/api/admin/dashboard')).body.counts;
  assert.equal(sesudah.berita, sebelum.berita + 1, 'jumlah berita bertambah satu');
  assert.equal(sesudah.drafts.berita, sebelum.drafts.berita + 1, 'draft berita bertambah satu');
});

test('dashboard menampilkan berita terbaru dari database', async () => {
  const res = await admin.request('/api/admin/dashboard');
  assert.equal(res.status, 200);
  assert.equal(res.body.recentBerita[0].judul, `${PREFIX}Berita Uji Dashboard`, 'berita terbaru muncul paling atas');
});

test('pencarian memvalidasi kata kunci terlalu pendek', async () => {
  const res = await admin.request('/api/admin/search?q=a');
  assert.equal(res.status, 400, res.text);
});

test('pencarian mengembalikan hasil lintas konten dengan tautan halaman', async () => {
  const res = await admin.request(`/api/admin/search?q=${encodeURIComponent(`${PREFIX}berita`)}`);
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.query, `${PREFIX}berita`);
  const hit = res.body.data.find((item) => item.type === 'berita');
  assert.ok(hit, 'hasil berita ditemukan');
  assert.match(hit.to, /^\/dashboard\/berita\?cari=/);
  assert.ok(hit.title.includes(PREFIX));
  assert.equal(hit.label, 'Berita');
});

test('pencarian membatasi jumlah hasil per kategori', async () => {
  for (let i = 0; i < 4; i += 1) {
    await prisma.berita.create({
      data: {
        judul: `${PREFIX}Seri ${i}`,
        slug: `${PREFIX}seri-${i}`,
        konten: '<p>Isi.</p>',
        status: 'published',
        penulis: 'Tim Uji',
      },
    });
  }
  const dibatasi = await admin.request(`/api/admin/search?q=${encodeURIComponent(PREFIX)}&limit=2`);
  assert.equal(dibatasi.status, 200);
  const jumlahBerita = dibatasi.body.data.filter((item) => item.type === 'berita').length;
  assert.ok(jumlahBerita <= 2, `hasil berita dibatasi limit (dapat ${jumlahBerita})`);

  const melebihi = await admin.request(`/api/admin/search?q=${encodeURIComponent(PREFIX)}&limit=99`);
  assert.equal(melebihi.status, 400, 'limit di atas 10 ditolak');
});

test('pencarian tanpa hasil mengembalikan daftar kosong', async () => {
  const res = await admin.request('/api/admin/search?q=zzz-tidak-ada-apa-pun-zzz');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data, []);
});
