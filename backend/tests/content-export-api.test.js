// Tes integrasi endpoint export konten: otentikasi admin, hitung jumlah,
// filter status/rentang tanggal, dan keempat format keluaran.
//
// Fixture dibuat langsung lewat Prisma dengan tanggal di tahun 2099 supaya
// filter rentang tanggal mengisolasi data suite ini dari konten asli.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import argon2 from 'argon2';

// Mode tes dibaca oleh route export saat request berjalan (skip rate limit).
process.env.CONTENT_EXPORT_TEST_MODE = 'true';

const { app } = await import('../src/app.js');
const { prisma, closeDatabase } = await import('../src/db.js');

const PREFIX = 'exporttest-';
const PASSWORD = 'Test-Password-12345';
const ADMIN_EMAIL = `${PREFIX}admin@example.test`;
const APPLICANT_EMAIL = `${PREFIX}applicant@example.test`;
const FROM = '2099-01-01';
const TO = '2099-12-31';

let server;
let baseUrl;

function makeClient() {
  const jar = new Map();
  return {
    async request(path, options = {}) {
      const headers = { ...(options.headers || {}) };
      if (options.body && !(options.body instanceof FormData) && !headers['content-type']) headers['content-type'] = 'application/json';
      const csrf = jar.get('csrf_token');
      if (options.method && !['GET', 'HEAD'].includes(options.method) && csrf) headers['x-csrf-token'] = csrf;
      const cookie = [...jar.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
      if (cookie) headers.cookie = cookie;
      const res = await fetch(baseUrl + path, { ...options, headers });
      for (const raw of res.headers.getSetCookie?.() ?? []) {
        const [pair] = raw.split(';');
        const [key, value] = pair.split('=');
        if (value === '' || /Max-Age=0/i.test(raw)) jar.delete(key);
        else jar.set(key, value);
      }
      const buffer = Buffer.from(await res.arrayBuffer());
      return { status: res.status, headers: res.headers, buffer, text: buffer.toString('utf8') };
    },
  };
}

async function login(client, email) {
  await client.request('/api/auth/csrf');
  return client.request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: PASSWORD }) });
}

async function createUser(email, { withAdmin = false } = {}) {
  return prisma.user.create({
    data: {
      email,
      passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
      emailVerified: new Date(),
      role: withAdmin ? 'admin' : 'applicant',
      ...(withAdmin ? { admin: { create: { nama: 'Test Admin Export' } } } : {}),
    },
  });
}

const pdf = (offset) => new Date(`2099-0${offset}-01T00:00:00.000Z`);

async function createFixtures() {
  await prisma.berita.createMany({
    data: [
      {
        judul: `${PREFIX}Berita Published 'kutip'`,
        slug: `${PREFIX}berita-published`,
        ringkasan: 'Ringkasan 🎉',
        konten: '<p>Konten berita published</p>',
        penulis: 'Admin',
        status: 'published',
        createdAt: new Date('2099-01-10T02:00:00.000Z'),
      },
      {
        judul: `${PREFIX}Berita Draft \\ backslash`,
        slug: `${PREFIX}berita-draft`,
        ringkasan: null,
        konten: '<p>Konten berita draft</p>',
        status: 'draft',
        createdAt: new Date('2099-01-11T02:00:00.000Z'),
      },
    ],
  });
  await prisma.pengumuman.create({
    data: {
      judul: `${PREFIX}Pengumuman`,
      slug: `${PREFIX}pengumuman`,
      konten: '<p>Konten pengumuman</p>',
      status: 'published',
      tanggal: new Date('2099-02-01T00:00:00.000Z'),
      createdAt: new Date('2099-02-01T02:00:00.000Z'),
    },
  });
  await prisma.bkk.create({
    data: {
      perusahaan: `${PREFIX}PT Contoh`,
      posisi: 'Developer',
      deskripsi: '<p>Lowongan</p>',
      lokasi: 'Purwokerto',
      tipePekerjaan: 'Full-time',
      deadline: new Date('2099-03-01T00:00:00.000Z'),
      status: 'aktif',
      createdAt: new Date('2099-03-01T02:00:00.000Z'),
    },
  });
  await prisma.event.create({
    data: {
      judul: `${PREFIX}Event`,
      ringkasan: 'Ringkasan acara',
      deskripsi: '<p>Deskripsi acara</p>',
      kategori: 'awal_pkl',
      tanggalMulai: new Date('2099-04-01T00:00:00.000Z'),
      tanggalSelesai: new Date('2099-04-05T00:00:00.000Z'),
      lokasi: 'Lapangan',
      penyelenggara: 'Sekolah',
      status: 'published',
      createdAt: new Date('2099-04-01T02:00:00.000Z'),
    },
  });
}

async function cleanup() {
  await prisma.berita.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.pengumuman.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.bkk.deleteMany({ where: { perusahaan: { startsWith: PREFIX } } });
  await prisma.event.deleteMany({ where: { judul: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  await cleanup();
  await createUser(ADMIN_EMAIL, { withAdmin: true });
  await createUser(APPLICANT_EMAIL);
  await createFixtures();
});

after(async () => {
  await cleanup();
  await new Promise((resolve) => server.close(resolve));
  await closeDatabase();
});

const rangeQuery = `status=all&dateFrom=${FROM}&dateTo=${TO}`;

test('counts memerlukan login admin', async () => {
  const anonymous = makeClient();
  const res = await anonymous.request(`/api/admin/content-export/counts?${rangeQuery}`);
  assert.equal(res.status, 401);

  const applicant = makeClient();
  const loginRes = await login(applicant, APPLICANT_EMAIL);
  assert.equal(loginRes.status, 200);
  const forbidden = await applicant.request(`/api/admin/content-export/counts?${rangeQuery}`);
  assert.equal(forbidden.status, 403);
});

test('counts mengembalikan jumlah dari backend sesuai filter tanggal', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  const res = await admin.request(`/api/admin/content-export/counts?${rangeQuery}`);
  assert.equal(res.status, 200, res.text);
  const data = JSON.parse(res.text).data;
  assert.equal(data.categories.berita.count, 2);
  assert.equal(data.categories.pengumuman.count, 1);
  assert.equal(data.categories.bkk.count, 1);
  assert.equal(data.categories.events.count, 1);
  assert.equal(data.total, 5);
  // BKK tidak difilter draft/published.
  assert.equal(data.categories.bkk.statusFilterable, false);
  assert.equal(data.categories.berita.statusFilterable, true);
});

test('counts menerapkan filter status pada kategori yang mendukung', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  const res = await admin.request(`/api/admin/content-export/counts?status=draft&dateFrom=${FROM}&dateTo=${TO}`);
  const data = JSON.parse(res.text).data;
  assert.equal(data.categories.berita.count, 1);
  assert.equal(data.categories.pengumuman.count, 0);
  assert.equal(data.categories.events.count, 0);
  // BKK tetap dihitung karena statusnya enum aktif/ditutup.
  assert.equal(data.categories.bkk.count, 1);
});

test('export JSON memuat kategori terpilih, field benar, tanpa data sensitif', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  const res = await admin.request('/api/admin/content-export', {
    method: 'POST',
    body: JSON.stringify({ categories: ['berita', 'events'], format: 'json', status: 'all', dateFrom: FROM, dateTo: TO }),
  });
  assert.equal(res.status, 200, res.text);
  assert.match(res.headers.get('content-disposition') || '', /attachment; filename="smktelkom-konten-\d{8}-\d{6}\.json"/);
  assert.match(res.headers.get('content-type') || '', /application\/json/);
  assert.match(res.headers.get('cache-control') || '', /no-store/);

  const json = JSON.parse(res.text);
  assert.equal(json.format, 'smktelkom-content-export');
  assert.equal(json.data.berita.length, 2);
  assert.equal(json.data.events.length, 1);
  // Kategori tidak dipilih tetap kosong.
  assert.equal(json.data.bkk.length, 0);
  assert.equal(json.data.pengumuman.length, 0);
  // Enum Event dinormalisasi ke bentuk API.
  assert.equal(json.data.events[0].kategori, 'awal-pkl');
  // Unicode utuh.
  assert.ok(json.data.berita.some((row) => row.ringkasan === 'Ringkasan 🎉'));
  // Tidak ada data autentikasi/secret.
  assert.doesNotMatch(res.text, /passwordHash|password_hash/);
  assert.doesNotMatch(res.text, new RegExp(ADMIN_EMAIL));
});

test('export SQL memakai header transaksi dan ekstensi .sql', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  const res = await admin.request('/api/admin/content-export', {
    method: 'POST',
    body: JSON.stringify({ categories: ['berita'], format: 'sql', status: 'all', dateFrom: FROM, dateTo: TO }),
  });
  assert.equal(res.status, 200, res.text);
  assert.match(res.headers.get('content-disposition') || '', /smktelkom-konten-\d{8}-\d{6}\.sql/);
  assert.match(res.text, /SET NAMES utf8mb4;/);
  assert.match(res.text, /START TRANSACTION;/);
  assert.match(res.text, /INSERT INTO `berita`/);
  assert.match(res.text, /COMMIT;/);
  assert.doesNotMatch(res.text, /REPLACE INTO/i);
});

test('export Markdown mengembalikan ZIP (.zip) dengan signature PK', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  const res = await admin.request('/api/admin/content-export', {
    method: 'POST',
    body: JSON.stringify({ categories: ['berita', 'pengumuman'], format: 'markdown', status: 'all', dateFrom: FROM, dateTo: TO }),
  });
  assert.equal(res.status, 200, res.text);
  assert.match(res.headers.get('content-disposition') || '', /smktelkom-konten-\d{8}-\d{6}\.zip/);
  assert.match(res.headers.get('content-type') || '', /application\/zip/);
  // Local file header signature "PK\x03\x04".
  assert.equal(res.buffer.readUInt32LE(0), 0x04034b50);
});

test('export WXR mengembalikan XML WXR dengan namespace yang benar', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  const res = await admin.request('/api/admin/content-export', {
    method: 'POST',
    body: JSON.stringify({ categories: ['berita', 'pengumuman', 'bkk', 'events'], format: 'wordpress_wxr', status: 'all', dateFrom: FROM, dateTo: TO }),
  });
  assert.equal(res.status, 200, res.text);
  assert.match(res.headers.get('content-disposition') || '', /smktelkom-wordpress-export-\d{8}-\d{6}\.xml/);
  assert.match(res.headers.get('content-type') || '', /application\/xml/);
  assert.match(res.text, /^<\?xml version="1\.0" encoding="UTF-8" \?>/);
  assert.match(res.text, /xmlns:wp="http:\/\/wordpress\.org\/export\/1\.2\/"/);
  assert.match(res.text, /<wp:wxr_version>1\.2<\/wp:wxr_version>/);
  assert.equal((res.text.match(/<item>/g) || []).length, 5);
});

test('kategori atau format di luar allowlist ditolak', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  for (const body of [
    { categories: ['users'], format: 'json' },
    { categories: ['berita'], format: 'csv' },
    { categories: [], format: 'json' },
    { categories: ['berita'], format: 'json', dateFrom: '2099-12-31', dateTo: '2099-01-01' },
  ]) {
    const res = await admin.request('/api/admin/content-export', { method: 'POST', body: JSON.stringify(body) });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(JSON.parse(res.text).code, 'validation_error');
  }
});

test('field sensitif di luar allowlist tidak pernah diekspor meski ada di tabel lain', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  const res = await admin.request('/api/admin/content-export', {
    method: 'POST',
    body: JSON.stringify({ categories: ['berita', 'pengumuman', 'bkk', 'events'], format: 'json', status: 'all', dateFrom: FROM, dateTo: TO }),
  });
  const text = res.text;
  for (const forbidden of ['session', 'tokenHash', 'token_hash', 'encryptedApiKey', 'encrypted_api_key', 'passwordHash', 'nexa']) {
    assert.equal(text.includes(forbidden), false, `tidak boleh memuat ${forbidden}`);
  }
});