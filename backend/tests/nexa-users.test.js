import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import argon2 from 'argon2';
import { app } from '../src/app.js';
import { prisma, closeDatabase } from '../src/db.js';

// Direktori pengguna NEXA:
// - hanya admin yang dapat membaca daftar/detail;
// - daftar tidak pernah memuat nomor HP, detail memuatnya;
// - pencarian, filter kategori, dan urutan terbaru bekerja;
// - submit pra-chat yang diulang dengan kunci sama tidak membuat profil ganda;
// - profil tidak ikut terhapus saat sesi chat berakhir.

const PREFIX = 'nexa-dir-';
const PASSWORD = 'Test-Password-12345';
const ADMIN_EMAIL = `${PREFIX}admin@example.test`;
const USER_EMAIL = `${PREFIX}user@example.test`;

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
        const index = pair.indexOf('=');
        const key = pair.slice(0, index);
        const value = pair.slice(index + 1);
        if (value === '' || /Max-Age=0/i.test(raw)) jar.delete(key);
        else jar.set(key, value);
      }
      const text = await res.text();
      let body = null;
      try { body = text ? JSON.parse(text) : null; } catch { body = text; }
      return { status: res.status, body };
    },
  };
}

async function login(email) {
  const client = makeClient();
  await client.request('/api/auth/csrf');
  const res = await client.request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: PASSWORD }) });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return client;
}

const buatProfil = (data) => prisma.nexaUser.create({
  data: {
    consentAt: new Date(),
    consentVersion: 'test',
    retentionUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    ...data,
  },
});

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  await prisma.nexaSession.deleteMany({ where: { fullName: { startsWith: PREFIX } } });
  await prisma.nexaUser.deleteMany({ where: { fullName: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
      emailVerified: new Date(),
      role: 'admin',
      admin: { create: { nama: 'Direktori Admin' } },
    },
  });
  await prisma.user.create({
    data: {
      email: USER_EMAIL,
      passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
      emailVerified: new Date(),
      role: 'applicant',
    },
  });
});

beforeEach(async () => {
  await prisma.nexaSession.deleteMany({ where: { fullName: { startsWith: PREFIX } } });
  await prisma.nexaUser.deleteMany({ where: { fullName: { startsWith: PREFIX } } });
});

after(async () => {
  await prisma.nexaSession.deleteMany({ where: { fullName: { startsWith: PREFIX } } });
  await prisma.nexaUser.deleteMany({ where: { fullName: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await new Promise((resolve) => server.close(resolve));
  await closeDatabase();
});

test('daftar pengguna NEXA menolak tamu dan pengguna non-admin', async () => {
  const tamu = makeClient();
  const tanpaLogin = await tamu.request('/api/admin/nexa-users');
  assert.equal(tanpaLogin.status, 401);

  const nonAdmin = await login(USER_EMAIL);
  const ditolak = await nonAdmin.request('/api/admin/nexa-users');
  assert.equal(ditolak.status, 403);
});

test('admin melihat daftar terbaru lebih dulu tanpa nomor HP', async () => {
  const kini = Date.now();
  await buatProfil({ fullName: `${PREFIX} Lama`, phone: '+628111111111', age: 16, category: 'sekolah', organization: 'SMP A', createdAt: new Date(kini - 60_000) });
  await buatProfil({ fullName: `${PREFIX} Baru`, phone: '+628222222222', age: 20, category: 'instansi', organization: 'Dinas B', createdAt: new Date(kini) });
  await buatProfil({ fullName: `${PREFIX} Tengah`, phone: '+628333333333', age: 30, category: 'instansi', createdAt: new Date(kini - 30_000) });

  const admin = await login(ADMIN_EMAIL);
  const res = await admin.request(`/api/admin/nexa-users?search=${encodeURIComponent(PREFIX)}&limit=2&page=1`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.length, 2);
  assert.equal(res.body.data[0].fullName, `${PREFIX} Baru`);
  assert.equal(res.body.data[1].fullName, `${PREFIX} Tengah`);
  assert.equal(res.body.pagination.total, 3);
  assert.equal(res.body.pagination.pages, 2);

  for (const row of res.body.data) {
    assert.equal(row.phone, undefined, 'daftar tidak memuat nomor HP');
    assert.ok(row.id && row.fullName && row.category && row.age);
    assert.ok(['active', 'expired'].includes(row.retentionStatus));
  }

  const halamanDua = await admin.request(`/api/admin/nexa-users?search=${encodeURIComponent(PREFIX)}&limit=2&page=2`);
  assert.equal(halamanDua.body.data.length, 1);
  assert.equal(halamanDua.body.data[0].fullName, `${PREFIX} Lama`);
});

test('filter kategori membatasi hasil tanpa mengubah urutan', async () => {
  await buatProfil({ fullName: `${PREFIX} S1`, phone: '+628111111111', age: 16, category: 'sekolah' });
  await buatProfil({ fullName: `${PREFIX} I1`, phone: '+628222222222', age: 21, category: 'instansi' });

  const admin = await login(ADMIN_EMAIL);
  const res = await admin.request(`/api/admin/nexa-users?search=${encodeURIComponent(PREFIX)}&category=instansi`);
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].fullName, `${PREFIX} I1`);

  const salah = await admin.request('/api/admin/nexa-users?category=umum');
  assert.equal(salah.status, 400, 'kategori di luar enum ditolak');
});

test('detail admin memuat nomor HP, daftar tidak', async () => {
  const profil = await buatProfil({ fullName: `${PREFIX} Detail`, phone: '+6281234567890', age: 17, category: 'sekolah', organization: 'SMK C' });
  const admin = await login(ADMIN_EMAIL);
  const detail = await admin.request(`/api/admin/nexa-users/${profil.id}`);
  assert.equal(detail.status, 200, JSON.stringify(detail.body));
  assert.equal(detail.body.data.phone, '+6281234567890');
  assert.equal(detail.body.data.fullName, `${PREFIX} Detail`);
  assert.ok(detail.body.data.consentAt);

  const hilang = await admin.request('/api/admin/nexa-users/00000000-0000-4000-8000-000000000000');
  assert.equal(hilang.status, 404);
  const bukanUuid = await admin.request('/api/admin/nexa-users/bukan-uuid');
  assert.equal(bukanUuid.status, 400);
});

test('submit pra-chat berulang dengan kunci sama tidak membuat profil ganda', async () => {
  const tamu = makeClient();
  await tamu.request('/api/auth/csrf');
  const body = {
    nama: `${PREFIX} Idempoten`,
    telepon: '081234567890',
    usia: 16,
    kategori: 'sekolah',
    persetujuan: true,
    idempotencyKey: 'dir-idem-key-0001',
  };
  const satu = await tamu.request('/api/ai/stela/session', { method: 'POST', body: JSON.stringify(body) });
  assert.equal(satu.status, 201, JSON.stringify(satu.body));
  const dua = await tamu.request('/api/ai/stela/session', { method: 'POST', body: JSON.stringify(body) });
  assert.equal(dua.status, 201, JSON.stringify(dua.body));

  const jumlah = await prisma.nexaUser.count({ where: { fullName: `${PREFIX} Idempoten` } });
  assert.equal(jumlah, 1, 'satu profil meski submit dua kali');

  const profil = await prisma.nexaUser.findFirst({ where: { fullName: `${PREFIX} Idempoten` } });
  const sesi = await prisma.nexaSession.findFirst({ where: { fullName: `${PREFIX} Idempoten` } });
  assert.equal(sesi.nexaUserId, profil.id, 'sesi terhubung ke profil');
});

test('profil pengguna bertahan saat sesi chat kedaluwarsa', async () => {
  const tamu = makeClient();
  await tamu.request('/api/auth/csrf');
  const res = await tamu.request('/api/ai/stela/session', {
    method: 'POST',
    body: JSON.stringify({ nama: `${PREFIX} Retensi`, telepon: '081234567891', usia: 18, kategori: 'instansi', persetujuan: true }),
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));

  const sesi = await prisma.nexaSession.findFirst({ where: { fullName: `${PREFIX} Retensi` } });
  await prisma.nexaSession.update({ where: { id: sesi.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await prisma.nexaSession.delete({ where: { id: sesi.id } });

  const profil = await prisma.nexaUser.findUnique({ where: { id: sesi.nexaUserId } });
  assert.ok(profil, 'profil tetap ada setelah sesi dihapus');
  assert.equal(profil.fullName, `${PREFIX} Retensi`);
});