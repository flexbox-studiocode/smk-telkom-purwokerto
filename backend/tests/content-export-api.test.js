// Tes integrasi endpoint export konten: otentikasi admin, hitung jumlah,
// filter status/rentang tanggal, dan keempat format keluaran.
//
// Fixture dibuat langsung lewat Prisma dengan tanggal di tahun 2099 supaya
// filter rentang tanggal mengisolasi data suite ini dari konten asli.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import argon2 from 'argon2';

// Mode tes dibaca oleh route export saat request berjalan (skip rate limit).
process.env.CONTENT_EXPORT_TEST_MODE = 'true';

const { app } = await import('../src/app.js');
const { prisma, closeDatabase } = await import('../src/db.js');

// Pembaca ZIP minimal: cukup untuk membaca nama dan isi entri (deflate) pada
// hasil export Markdown. Memakai End of Central Directory + central directory.
function readZipEntries(buffer) {
  let eocd = -1;
  for (let i = buffer.length - 22; i >= 0; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  assert.notEqual(eocd, -1, 'EOCD tidak ditemukan');
  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    assert.equal(buffer.readUInt32LE(offset), 0x02014b50, 'central header signature');
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const raw = buffer.subarray(dataStart, dataStart + compressedSize);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    entries.push({ name, data: data.toString('utf8') });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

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
  // Prestasi: satu published (mei) dan satu draft (juni) untuk menguji filter
  // status dan rentang tanggal pada kolom `tanggal`.
  await prisma.prestasi.createMany({
    data: [
      {
        judul: `${PREFIX}Prestasi Published`,
        slug: `${PREFIX}prestasi-published`,
        kategori: 'Web Technology',
        deskripsi: '<p>Prestasi nasional 🏆</p>',
        tingkat: 'Nasional',
        gambarUrl: 'https://example.test/prestasi.jpg',
        instagramUrl: 'https://instagram.com/p/contoh',
        tanggal: new Date('2099-05-11T00:00:00.000Z'),
        status: 'published',
        createdAt: new Date('2099-05-12T02:00:00.000Z'),
      },
      {
        judul: `${PREFIX}Prestasi Draft`,
        slug: `${PREFIX}prestasi-draft`,
        kategori: 'Robotika',
        deskripsi: '<p>Draf prestasi</p>',
        tingkat: null,
        tanggal: new Date('2099-06-01T00:00:00.000Z'),
        status: 'draft',
        createdAt: new Date('2099-06-02T02:00:00.000Z'),
      },
    ],
  });
}

async function cleanup() {
  await prisma.berita.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.pengumuman.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.bkk.deleteMany({ where: { perusahaan: { startsWith: PREFIX } } });
  await prisma.event.deleteMany({ where: { judul: { startsWith: PREFIX } } });
  await prisma.prestasi.deleteMany({ where: { slug: { startsWith: PREFIX } } });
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
  assert.equal(data.categories.prestasi.count, 2);
  assert.equal(data.categories.berita.count, 2);
  assert.equal(data.categories.pengumuman.count, 1);
  assert.equal(data.categories.bkk.count, 1);
  assert.equal(data.categories.events.count, 1);
  assert.equal(data.total, 7);
  // BKK tidak difilter draft/published; Prestasi mendukung draft/published.
  assert.equal(data.categories.bkk.statusFilterable, false);
  assert.equal(data.categories.berita.statusFilterable, true);
  assert.equal(data.categories.prestasi.statusFilterable, true);
  // Urutan kategori mengikuti allowlist backend (Prestasi pertama).
  assert.deepEqual(Object.keys(data.categories), ['prestasi', 'bkk', 'berita', 'pengumuman', 'events', 'hall_of_fame', 'project_showcase']);
});

test('counts menerapkan filter status pada kategori yang mendukung', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  const res = await admin.request(`/api/admin/content-export/counts?status=draft&dateFrom=${FROM}&dateTo=${TO}`);
  const data = JSON.parse(res.text).data;
  assert.equal(data.categories.prestasi.count, 1);
  assert.equal(data.categories.berita.count, 1);
  assert.equal(data.categories.pengumuman.count, 0);
  assert.equal(data.categories.events.count, 0);
  // BKK tetap dihitung karena statusnya enum aktif/ditutup.
  assert.equal(data.categories.bkk.count, 1);
});

test('filter tanggal Prestasi memakai kolom tanggal dalam rentang', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  // Hanya Mei 2099: satu-satunya prestasi pada bulan itu.
  const res = await admin.request('/api/admin/content-export/counts?status=all&dateFrom=2099-05-01&dateTo=2099-05-31');
  const data = JSON.parse(res.text).data;
  assert.equal(data.categories.prestasi.count, 1);
  // Rentang di luar tanggal prestasi -> kosong.
  const outer = await admin.request('/api/admin/content-export/counts?status=all&dateFrom=2099-07-01&dateTo=2099-07-31');
  assert.equal(JSON.parse(outer.text).data.categories.prestasi.count, 0);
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
  assert.equal(json.data.prestasi.length, 0);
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

test('export Prestasi saja berisi data Prestasi tanpa kategori lain (JSON)', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);
  const res = await admin.request('/api/admin/content-export', {
    method: 'POST',
    body: JSON.stringify({ categories: ['prestasi'], format: 'json', status: 'all', dateFrom: FROM, dateTo: TO }),
  });
  assert.equal(res.status, 200, res.text);
  const json = JSON.parse(res.text);
  assert.equal(json.metadata.totalRecords, 2);
  assert.equal(json.metadata.counts.prestasi, 2);
  assert.deepEqual(json.filters.categories, ['prestasi']);
  // Tidak ada record kategori lain.
  for (const key of ['berita', 'pengumuman', 'bkk', 'events']) {
    assert.equal(json.data[key].length, 0, `${key} harus kosong`);
  }
  const record = json.data.prestasi.find((row) => row.slug === `${PREFIX}prestasi-published`);
  assert.equal(record.judul, `${PREFIX}Prestasi Published`);
  assert.equal(record.kategori, 'Web Technology');
  assert.equal(record.tingkat, 'Nasional');
  assert.equal(record.instagramUrl, 'https://instagram.com/p/contoh');
  assert.equal(record.gambarUrl, 'https://example.test/prestasi.jpg');
  assert.equal(record.status, 'published');
  assert.equal(record.tanggal, '2099-05-11T00:00:00.000Z');
  // Tidak ada duplikasi ID.
  const ids = json.data.prestasi.map((row) => row.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('export SQL, Markdown, dan WXR memuat Prestasi bersama kategori lain', async () => {
  const admin = makeClient();
  await login(admin, ADMIN_EMAIL);

  const sqlRes = await admin.request('/api/admin/content-export', {
    method: 'POST',
    body: JSON.stringify({ categories: ['prestasi', 'berita'], format: 'sql', status: 'all', dateFrom: FROM, dateTo: TO }),
  });
  assert.equal(sqlRes.status, 200, sqlRes.text);
  assert.match(sqlRes.text, /INSERT INTO `prestasi`/);
  assert.match(sqlRes.text, /INSERT INTO `berita`/);
  // Kategori Prestasi berupa teks bebas dan deskripsi unicode tetap utuh.
  assert.ok(sqlRes.text.includes("'Web Technology'"));
  assert.ok(sqlRes.text.includes('🏆'));

  const mdRes = await admin.request('/api/admin/content-export', {
    method: 'POST',
    body: JSON.stringify({ categories: ['prestasi'], format: 'markdown', status: 'all', dateFrom: FROM, dateTo: TO }),
  });
  assert.equal(mdRes.status, 200, mdRes.text);
  assert.equal(mdRes.buffer.readUInt32LE(0), 0x04034b50);
  // Baca isi ZIP (deflate) untuk memastikan berkas Prestasi benar-benar ada.
  const mdEntries = readZipEntries(mdRes.buffer);
  assert.ok(mdEntries.some((entry) => entry.name.startsWith('smktelkom-export/prestasi/')), 'harus ada berkas prestasi');
  assert.equal(mdEntries.filter((entry) => entry.name.endsWith('.md')).length, 2);
  const prestasiMd = mdEntries.filter((entry) => entry.name.includes('/prestasi/')).map((entry) => entry.data);
  assert.ok(prestasiMd.some((md) => md.includes('achievement_level')), 'frontmatter prestasi harus ikut');
  assert.ok(prestasiMd.some((md) => md.includes('Web Technology')));

  const wxrRes = await admin.request('/api/admin/content-export', {
    method: 'POST',
    body: JSON.stringify({ categories: ['prestasi'], format: 'wordpress_wxr', status: 'all', dateFrom: FROM, dateTo: TO }),
  });
  assert.equal(wxrRes.status, 200, wxrRes.text);
  assert.equal((wxrRes.text.match(/<item>/g) || []).length, 2);
  assert.ok(wxrRes.text.includes('<category domain="category" nicename="prestasi">'));
  assert.ok(wxrRes.text.includes('smktelkom_achievement_level'));
  assert.ok(wxrRes.text.includes(`${PREFIX}prestasi-published`));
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
    body: JSON.stringify({ categories: ['prestasi', 'berita', 'pengumuman', 'bkk', 'events'], format: 'json', status: 'all', dateFrom: FROM, dateTo: TO }),
  });
  const text = res.text;
  for (const forbidden of ['session', 'tokenHash', 'token_hash', 'encryptedApiKey', 'encrypted_api_key', 'passwordHash', 'nexa']) {
    assert.equal(text.includes(forbidden), false, `tidak boleh memuat ${forbidden}`);
  }
});