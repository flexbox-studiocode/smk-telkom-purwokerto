import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { app } from '../src/app.js';
import { prisma, closeDatabase } from '../src/db.js';
import { hashToken } from '../src/utils/crypto.js';

// Riwayat login admin: login sukses mencatat sesi + metadata, gagal tidak;
// logout/expired/revoked punya status yang benar; API admin terlindungi,
// terpaginasi, dan tidak pernah membocorkan token/hash token.
const PREFIX = 'loginhist-';
const PASSWORD = 'Test-Password-12345';
const ADMIN_EMAIL = `${PREFIX}admin@example.test`;
const SECOND_ADMIN_EMAIL = `${PREFIX}admin2@example.test`;
const APPLICANT_EMAIL = `${PREFIX}applicant@example.test`;

const UA_CHROME_WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Mobile Safari/537.36';
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
const UA_WEIRD = 'Totally-Not-A-Browser/1.0 (weird)';

let server;
let baseUrl;
let adminUser;
let secondAdminUser;
let applicantUser;

function makeClient() {
  const jar = new Map();
  return {
    cookie: (name) => jar.get(name),
    setCookie: (name, value) => jar.set(name, value),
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
      return { status: res.status, body, text, headers: res.headers };
    },
  };
}

let ipCounter = 0;
function nextIp() {
  ipCounter += 1;
  // Setiap login memakai IP publik berbeda supaya rate limit login per-IP tidak
  // mengganggu suite, sekaligus menguji ekstraksi IP dari forwarded header.
  return `203.0.113.${ipCounter}`;
}

async function login(client, email = ADMIN_EMAIL, { password = PASSWORD, ua = UA_CHROME_WINDOWS, ip = nextIp() } = {}) {
  await client.request('/api/auth/csrf');
  return client.request('/api/auth/login', {
    method: 'POST',
    headers: { 'user-agent': ua, 'x-forwarded-for': ip },
    body: JSON.stringify({ email, password }),
  });
}

async function createUser(email, { withAdmin = false } = {}) {
  return prisma.user.create({
    data: {
      email,
      passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
      emailVerified: new Date(),
      role: withAdmin ? 'admin' : 'applicant',
      ...(withAdmin ? { admin: { create: { nama: `Admin ${email.split('@')[0]}` } } } : {}),
    },
  });
}

function historyRow(overrides = {}) {
  const now = new Date();
  return {
    userId: adminUser.id,
    sessionId: randomUUID(),
    emailSnapshot: ADMIN_EMAIL,
    deviceType: 'desktop',
    deviceName: 'Windows Desktop',
    browser: 'Chrome',
    browserVersion: '120',
    operatingSystem: 'Windows',
    osVersion: '10',
    userAgent: UA_CHROME_WINDOWS,
    ipAddress: '203.0.113.200',
    loginAt: now,
    lastActivityAt: now,
    expiresAt: new Date(now.getTime() + 86_400_000),
    status: 'active',
    ...overrides,
  };
}

let testStartedAt;

async function cleanup() {
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.adminLoginHistory.deleteMany({ where: { emailSnapshot: { startsWith: PREFIX } } });
  // Hanya baris audit yang dibuat selama suite ini dihapus, bukan seluruh tabel.
  if (testStartedAt) await prisma.adminLoginHistoryDeletion.deleteMany({ where: { createdAt: { gte: testStartedAt } } });
}

before(async () => {
  testStartedAt = new Date();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  await cleanup();
  adminUser = await createUser(ADMIN_EMAIL, { withAdmin: true });
  secondAdminUser = await createUser(SECOND_ADMIN_EMAIL, { withAdmin: true });
  applicantUser = await createUser(APPLICANT_EMAIL);
});

after(async () => {
  await cleanup();
  await new Promise((resolve) => server.close(resolve));
  await closeDatabase();
});

test('login admin membuat session dan satu riwayat terhubung', async () => {
  const client = makeClient();
  const res = await login(client);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.user.role, 'admin');
  assert.ok(res.body.user.id);

  const rawToken = client.cookie('session_token');
  assert.ok(rawToken, 'cookie sesi aktif');
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(rawToken) } });
  assert.ok(session, 'session tersimpan sebagai hash');
  assert.notEqual(session.tokenHash, rawToken);

  const history = await prisma.adminLoginHistory.findUnique({ where: { sessionId: session.id } });
  assert.ok(history, 'riwayat memakai session id yang sama');
  assert.equal(history.userId, adminUser.id);
  assert.equal(history.emailSnapshot, ADMIN_EMAIL);
  assert.equal(history.status, 'active');
  assert.ok(Math.abs(history.loginAt.getTime() - Date.now()) < 30_000, 'loginAt dari waktu server');
  assert.equal(history.expiresAt.getTime(), session.expiresAt.getTime());
});

test('login gagal tidak membuat session maupun riwayat', async () => {
  const beforeCount = await prisma.adminLoginHistory.count();
  const client = makeClient();
  const res = await login(client, ADMIN_EMAIL, { password: 'wrong-password-12345' });
  assert.equal(res.status, 401);
  const afterCount = await prisma.adminLoginHistory.count();
  assert.equal(afterCount, beforeCount, 'login gagal tidak dicatat sebagai login berhasil');
  assert.equal(client.cookie('session_token'), undefined);
});

test('User-Agent Chrome desktop, Android, dan iOS terdeteksi', async () => {
  const desktop = makeClient();
  await login(desktop, ADMIN_EMAIL, { ua: UA_CHROME_WINDOWS });
  const desktopRow = await prisma.adminLoginHistory.findFirst({ where: { sessionId: (await prisma.session.findUnique({ where: { tokenHash: hashToken(desktop.cookie('session_token')) } })).id } });
  assert.equal(desktopRow.deviceType, 'desktop');
  assert.equal(desktopRow.operatingSystem, 'Windows');
  assert.equal(desktopRow.browser, 'Chrome');
  assert.equal(desktopRow.deviceName, 'Windows Desktop');

  const android = makeClient();
  await login(android, ADMIN_EMAIL, { ua: UA_ANDROID });
  const androidSession = await prisma.session.findUnique({ where: { tokenHash: hashToken(android.cookie('session_token')) } });
  const androidRow = await prisma.adminLoginHistory.findUnique({ where: { sessionId: androidSession.id } });
  assert.equal(androidRow.deviceType, 'mobile');
  assert.equal(androidRow.operatingSystem, 'Android');
  assert.equal(androidRow.deviceName, 'Samsung Mobile');

  const iphone = makeClient();
  await login(iphone, ADMIN_EMAIL, { ua: UA_IPHONE });
  const iphoneSession = await prisma.session.findUnique({ where: { tokenHash: hashToken(iphone.cookie('session_token')) } });
  const iphoneRow = await prisma.adminLoginHistory.findUnique({ where: { sessionId: iphoneSession.id } });
  assert.equal(iphoneRow.deviceType, 'mobile');
  assert.equal(iphoneRow.operatingSystem, 'iOS');
  assert.equal(iphoneRow.browser, 'Safari');
});

test('User-Agent asing tetap aman dan metadata tidak kosong', async () => {
  const client = makeClient();
  const res = await login(client, ADMIN_EMAIL, { ua: UA_WEIRD });
  assert.equal(res.status, 200);
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(client.cookie('session_token')) } });
  const row = await prisma.adminLoginHistory.findUnique({ where: { sessionId: session.id } });
  assert.ok(['unknown', 'desktop'].includes(row.deviceType));
  assert.ok(row.browser.length > 0);
  assert.ok(row.operatingSystem.length > 0);
  assert.ok(row.userAgent.length <= 512);
});

test('IP diambil dari trust proxy, bukan header mentah', async () => {
  const client = makeClient();
  await login(client, ADMIN_EMAIL, { ip: '198.51.100.7' });
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(client.cookie('session_token')) } });
  const row = await prisma.adminLoginHistory.findUnique({ where: { sessionId: session.id } });
  assert.equal(row.ipAddress, '198.51.100.7');
});

test('logout mengubah status menjadi logged_out dan menyimpan riwayat', async () => {
  const client = makeClient();
  await login(client);
  const token = client.cookie('session_token');
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(token) } });

  const first = await client.request('/api/auth/logout', { method: 'POST' });
  assert.equal(first.status, 204);

  const history = await prisma.adminLoginHistory.findUnique({ where: { sessionId: session.id } });
  assert.ok(history, 'riwayat tidak dihapus saat logout');
  assert.equal(history.status, 'logged_out');
  assert.equal(history.endReason, 'logout');
  assert.ok(history.logoutAt instanceof Date);
  assert.equal(await prisma.session.findUnique({ where: { id: session.id } }), null);

  // Logout kedua tidak menimpa waktu logout pertama.
  const firstLogoutAt = history.logoutAt.getTime();
  const second = await client.request('/api/auth/logout', { method: 'POST' });
  assert.equal(second.status, 401, 'tanpa sesi, requireAuth menolak dengan 401');
  const afterSecond = await prisma.adminLoginHistory.findUnique({ where: { sessionId: session.id } });
  assert.equal(afterSecond.logoutAt.getTime(), firstLogoutAt);
});

test('sesi kedaluwarsa tampil sebagai expired tanpa menghapus riwayat', async () => {
  const expired = await prisma.adminLoginHistory.create({
    data: historyRow({ expiresAt: new Date(Date.now() - 60_000) }),
  });
  const admin = makeClient();
  await login(admin);
  const detail = await admin.request(`/api/admin/login-history/${expired.id}`);
  assert.equal(detail.status, 200, JSON.stringify(detail.body));
  assert.equal(detail.body.data.status, 'expired');
});

test('endpoint admin menolak tamu dan pengguna non-admin', async () => {
  const guest = makeClient();
  assert.equal((await guest.request('/api/admin/login-history')).status, 401);

  const applicant = makeClient();
  await login(applicant, APPLICANT_EMAIL);
  assert.equal((await applicant.request('/api/admin/login-history')).status, 403);
  assert.equal((await applicant.request('/api/admin/login-history/stats')).status, 403);
});

test('admin melihat daftar, detail, dan stats terbaru', async () => {
  const admin = makeClient();
  await login(admin);

  const list = await admin.request('/api/admin/login-history?limit=5&page=1');
  assert.equal(list.status, 200, JSON.stringify(list.body));
  assert.ok(Array.isArray(list.body.data));
  assert.ok(list.body.pagination.total >= 1);
  const first = list.body.data[0];
  assert.ok(first.email && first.deviceType && first.loginAt && first.status);
  assert.equal(first.ipAddress, undefined, 'IP tidak tampil di list');
  assert.equal(first.userAgent, undefined, 'User-Agent tidak tampil di list');

  const detail = await admin.request(`/api/admin/login-history/${first.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.id, first.id);
  assert.ok('ipAddress' in detail.body.data);
  assert.ok('userAgent' in detail.body.data);

  const stats = await admin.request('/api/admin/login-history/stats');
  assert.equal(stats.status, 200, 'route /stats tidak dianggap sebagai :id');
  for (const key of ['loginsToday', 'activeSessions', 'devices', 'admins']) {
    assert.equal(typeof stats.body.data[key], 'number', `${key} berupa angka dari backend`);
  }
});

test('pagination, search, filter status, dan filter device bekerja', async () => {
  const base = Date.now();
  await prisma.adminLoginHistory.createMany({
    data: [
      historyRow({ emailSnapshot: `${PREFIX}paginate@example.test`, loginAt: new Date(base - 3000), deviceType: 'desktop', status: 'logged_out' }),
      historyRow({ emailSnapshot: `${PREFIX}paginate@example.test`, loginAt: new Date(base - 2000), deviceType: 'mobile', status: 'logged_out' }),
      historyRow({ emailSnapshot: `${PREFIX}paginate@example.test`, loginAt: new Date(base - 1000), deviceType: 'tablet', status: 'revoked' }),
    ],
  });

  const admin = makeClient();
  await login(admin);
  const search = encodeURIComponent(`${PREFIX}paginate`);
  const page1 = await admin.request(`/api/admin/login-history?search=${search}&limit=2&page=1&sort=oldest`);
  assert.equal(page1.status, 200);
  assert.equal(page1.body.data.length, 2);
  assert.equal(page1.body.pagination.total, 3);
  assert.equal(page1.body.pagination.pages, 2);
  assert.ok(page1.body.data[0].loginAt <= page1.body.data[1].loginAt, 'sort=oldest naik');

  const page2 = await admin.request(`/api/admin/login-history?search=${search}&limit=2&page=2&sort=oldest`);
  assert.equal(page2.body.data.length, 1);

  const mobile = await admin.request(`/api/admin/login-history?search=${search}&deviceType=mobile`);
  assert.equal(mobile.body.data.length, 1);
  assert.equal(mobile.body.data[0].deviceType, 'mobile');

  const revoked = await admin.request(`/api/admin/login-history?search=${search}&status=revoked`);
  assert.equal(revoked.body.data.length, 1);
  assert.equal(revoked.body.data[0].status, 'revoked');

  const invalid = await admin.request('/api/admin/login-history?status=aktif');
  assert.equal(invalid.status, 400, 'status di luar enum ditolak');
});

test('detail menolak ID tidak valid dan tidak ditemukan', async () => {
  const admin = makeClient();
  await login(admin);
  assert.equal((await admin.request('/api/admin/login-history/bukan-uuid')).status, 400);
  assert.equal((await admin.request('/api/admin/login-history/00000000-0000-4000-8000-000000000000')).status, 404);
});

test('hapus satu riwayat tidak mencabut sesi aktif dan membuat audit minimal', async () => {
  const victim = makeClient();
  await login(victim, SECOND_ADMIN_EMAIL);
  const token = victim.cookie('session_token');
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(token) } });
  const history = await prisma.adminLoginHistory.findUnique({ where: { sessionId: session.id } });
  const admin = makeClient();
  await login(admin);

  const deleted = await admin.request(`/api/admin/login-history/${history.id}`, { method: 'DELETE' });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
  assert.equal(deleted.body.data.activeSession, true);
  assert.equal(await prisma.adminLoginHistory.findUnique({ where: { id: history.id } }), null);
  assert.ok(await prisma.session.findUnique({ where: { id: session.id } }), 'hapus history tidak menghapus sesi');
  assert.equal((await victim.request('/api/auth/me')).status, 200, 'sesi aktif masih dapat dipakai');

  const audit = await prisma.adminLoginHistoryDeletion.findFirst({ where: { scope: 'single' }, orderBy: { createdAt: 'desc' } });
  assert.equal(audit.deletedCount, 1);
  assert.equal(audit.deletedActiveCount, 1);
  assert.equal(audit.actorUserId, adminUser.id);
  assert.deepEqual(Object.keys(audit).sort(), ['actorUserId', 'createdAt', 'deletedActiveCount', 'deletedCount', 'id', 'scope'].sort());
});

test('bulk delete inactive hanya menghapus riwayat nonaktif; scope all butuh konfirmasi', async () => {
  const now = new Date();
  const inactive = await prisma.adminLoginHistory.create({ data: historyRow({ status: 'logged_out', logoutAt: now }) });
  const expired = await prisma.adminLoginHistory.create({ data: historyRow({ expiresAt: new Date(now.getTime() - 60_000) }) });
  const active = await prisma.adminLoginHistory.create({ data: historyRow({ sessionId: randomUUID(), expiresAt: new Date(now.getTime() + 86_400_000) }) });
  const admin = makeClient();
  await login(admin);

  assert.equal((await admin.request('/api/admin/login-history/bulk-delete', { method: 'POST', body: JSON.stringify({ scope: 'all' }) })).status, 400);
  const result = await admin.request('/api/admin/login-history/bulk-delete', { method: 'POST', body: JSON.stringify({ scope: 'inactive', confirmation: true }) });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.ok(result.body.data.deletedCount >= 2);
  assert.equal(await prisma.adminLoginHistory.findUnique({ where: { id: inactive.id } }), null);
  assert.equal(await prisma.adminLoginHistory.findUnique({ where: { id: expired.id } }), null);
  assert.ok(await prisma.adminLoginHistory.findUnique({ where: { id: active.id } }), 'record aktif dipertahankan');

  const all = await admin.request('/api/admin/login-history/bulk-delete', { method: 'POST', body: JSON.stringify({ scope: 'all', confirmation: true }) });
  assert.equal(all.status, 200, JSON.stringify(all.body));
  assert.equal(await prisma.adminLoginHistory.findUnique({ where: { id: active.id } }), null);
});

test('endpoint hapus history menolak tamu, non-admin, dan CSRF tidak valid', async () => {
  const row = await prisma.adminLoginHistory.create({ data: historyRow({ status: 'logged_out' }) });
  const guest = makeClient();
  // Tamu tanpa token CSRF ditolak lebih dulu oleh middleware global (400).
  assert.equal((await guest.request(`/api/admin/login-history/${row.id}`, { method: 'DELETE' })).status, 400);
  await guest.request('/api/auth/csrf');
  assert.equal((await guest.request(`/api/admin/login-history/${row.id}`, { method: 'DELETE' })).status, 401, 'tamu dengan CSRF tetap ditolak karena tidak punya sesi');

  const applicant = makeClient();
  await login(applicant, APPLICANT_EMAIL);
  assert.equal((await applicant.request(`/api/admin/login-history/${row.id}`, { method: 'DELETE' })).status, 403);

  const admin = makeClient();
  await login(admin);
  // Bypass helper client supaya header CSRF tidak ikut dikirim.
  const noCsrf = await fetch(`${baseUrl}/api/admin/login-history/${row.id}`, { method: 'DELETE', headers: { cookie: `session_token=${admin.cookie('session_token')}` } });
  assert.equal(noCsrf.status, 400);
  assert.ok(await prisma.adminLoginHistory.findUnique({ where: { id: row.id } }));
});

test('revoke sesi lain mencabut sesi, menandai revoked, dan cookie lama ditolak', async () => {
  const victim = makeClient();
  await login(victim, SECOND_ADMIN_EMAIL);
  const victimToken = victim.cookie('session_token');
  const victimSession = await prisma.session.findUnique({ where: { tokenHash: hashToken(victimToken) } });
  const victimHistory = await prisma.adminLoginHistory.findUnique({ where: { sessionId: victimSession.id } });

  const admin = makeClient();
  await login(admin);
  const revoke = await admin.request(`/api/admin/login-history/${victimHistory.id}/revoke`, { method: 'POST' });
  assert.equal(revoke.status, 200, JSON.stringify(revoke.body));
  assert.equal(revoke.body.data.revoked, true);
  assert.equal(revoke.body.data.self, false);

  const updated = await prisma.adminLoginHistory.findUnique({ where: { id: victimHistory.id } });
  assert.equal(updated.status, 'revoked');
  assert.equal(updated.endReason, 'revoked');
  assert.ok(updated.revokedAt instanceof Date);
  assert.equal(updated.revokedBy, adminUser.id);
  assert.equal(await prisma.session.findUnique({ where: { id: victimSession.id } }), null);

  const me = await victim.request('/api/auth/me');
  assert.equal(me.status, 401, 'sesi yang dicabut tidak bisa dipakai lagi');

  const again = await admin.request(`/api/admin/login-history/${victimHistory.id}/revoke`, { method: 'POST' });
  assert.equal(again.status, 409, 'sesi yang sudah tidak aktif tidak dapat dicabut ulang');

  // Sesi admin peninjau tetap hidup: pencabutan tidak menyentuh sesi lain.
  assert.equal((await admin.request('/api/auth/me')).status, 200);
});

test('mencabut sesi sendiri membuat akses perangkat tersebut berakhir', async () => {
  const self = makeClient();
  await login(self);
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(self.cookie('session_token')) } });
  const history = await prisma.adminLoginHistory.findUnique({ where: { sessionId: session.id } });
  const res = await self.request(`/api/admin/login-history/${history.id}/revoke`, { method: 'POST' });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.self, true);
  assert.equal((await self.request('/api/auth/me')).status, 401);
  assert.equal((await self.request('/api/admin/login-history')).status, 401);
});

test('respons tidak membocorkan token, hash token, atau cookie', async () => {
  const client = makeClient();
  await login(client);
  const token = client.cookie('session_token');
  const admin = makeClient();
  await login(admin);
  const list = await admin.request('/api/admin/login-history?limit=100');
  const stats = await admin.request('/api/admin/login-history/stats');
  const detail = await admin.request(`/api/admin/login-history/${list.body.data[0].id}`);

  for (const payload of [list.text, stats.text, detail.text]) {
    assert.ok(!/tokenHash|token_hash|passwordHash|password_hash|session_token/i.test(payload), 'tidak ada nama field rahasia');
    assert.ok(!payload.includes(token), 'token plaintext tidak muncul');
  }
  assert.ok(!/tokenHash/.test(detail.text));
});

test('waktu tersimpan UTC dan tampil sesuai Asia/Jakarta sampai detik', async () => {
  const client = makeClient();
  const before = Date.now();
  await login(client);
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(client.cookie('session_token')) } });
  const row = await prisma.adminLoginHistory.findUnique({ where: { sessionId: session.id } });

  assert.ok(row.loginAt instanceof Date);
  assert.ok(row.loginAt.getTime() >= before - 5000 && row.loginAt.getTime() <= Date.now() + 5000);

  const jakarta = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(row.loginAt).filter((part) => part.type !== 'literal').reduce((acc, part) => ({ ...acc, [part.type]: part.value }), {});
  const shifted = new Date(row.loginAt.getTime() + 7 * 60 * 60 * 1000);
  assert.equal(jakarta.hour, String(shifted.getUTCHours()).padStart(2, '0'));
  assert.equal(jakarta.minute, String(shifted.getUTCMinutes()).padStart(2, '0'));
  assert.equal(jakarta.second, String(shifted.getUTCSeconds()).padStart(2, '0'));

  const detail = await (async () => {
    const admin = makeClient();
    await login(admin);
    return admin.request(`/api/admin/login-history/${row.id}`);
  })();
  assert.match(detail.body.data.loginAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, 'timestamp ISO UTC dengan milidetik');
});