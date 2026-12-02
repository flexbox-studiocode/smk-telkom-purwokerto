// Tes integrasi Hall of Fame & Project Showcase: jenis profil, validasi
// per-jenis, urutan unik, dan anggota proyek (multiple members).
//
// Fixture memakai prefix unik dan dibersihkan di before/after sehingga suite
// aman dijalankan berulang pada database lokal.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import argon2 from 'argon2';

// Isolasi berkas unggahan test dari folder produksi/lokal.
process.env.UPLOAD_ROOT = process.env.UPLOAD_ROOT_TEST || path.join(os.tmpdir(), 'smk-hof-project-test-uploads');

const { app } = await import('../src/app.js');
const { prisma, closeDatabase } = await import('../src/db.js');

const PREFIX = 'hofprojtest-';
const PASSWORD = 'Test-Password-12345';
const ADMIN_EMAIL = `${PREFIX}admin@example.test`;

let server;
let baseUrl;

function makeClient() {
  const jar = new Map();
  return {
    async request(path, options = {}) {
      const headers = { ...(options.headers || {}) };
      if (options.body && typeof options.body === 'string' && !headers['content-type']) headers['content-type'] = 'application/json';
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

function pelajarPayload(overrides = {}) {
  return {
    nama: `${PREFIX}Pelajar Contoh`,
    slug: `${PREFIX}pelajar-contoh`,
    jenisProfil: 'pelajar',
    programKeahlian: 'RPL',
    kelas: 'X PPLG 1',
    prestasi: 'Juara 1 LKS Web Technology',
    aktivitasSekarang: 'Anggota tim robotik',
    namaInstansi: 'SMK Telkom Purwokerto',
    deskripsi: '<p>Cerita pelajar</p>',
    urutan: 5001,
    status: 'published',
    ...overrides,
  };
}

function alumniPayload(overrides = {}) {
  return {
    nama: `${PREFIX}Alumni Contoh`,
    slug: `${PREFIX}alumni-contoh`,
    jenisProfil: 'alumni',
    tahunLulus: 2020,
    programKeahlian: 'TKJ',
    jabatanSekarang: 'Network Engineer',
    namaInstansi: 'PT Telkom Indonesia',
    deskripsi: '<p>Perjalanan karier</p>',
    urutan: 5002,
    status: 'published',
    ...overrides,
  };
}

async function cleanup() {
  await prisma.hallOfFame.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.studentProject.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

let admin;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  await cleanup();
  await prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
      emailVerified: new Date(),
      role: 'admin',
      admin: { create: { nama: 'Test Admin HOF' } },
    },
  });
  admin = makeClient();
  const res = await login(admin, ADMIN_EMAIL);
  assert.equal(res.status, 200, res.text);
});

after(async () => {
  await cleanup();
  await new Promise((resolve) => server.close(resolve));
  await closeDatabase();
});

// ── Hall of Fame: jenis profil ──

test('membuat profil pelajar dan alumni', async () => {
  const pelajar = await admin.request('/api/hall-of-fame', { method: 'POST', body: JSON.stringify(pelajarPayload()) });
  assert.equal(pelajar.status, 201, pelajar.text);
  assert.equal(pelajar.body.data.jenisProfil, 'pelajar');
  assert.equal(pelajar.body.data.kelas, 'X PPLG 1');

  const alumni = await admin.request('/api/hall-of-fame', { method: 'POST', body: JSON.stringify(alumniPayload()) });
  assert.equal(alumni.status, 201, alumni.text);
  assert.equal(alumni.body.data.jenisProfil, 'alumni');
  assert.equal(alumni.body.data.tahunLulus, 2020);
  // Field milik jenis lain dinormalkan ke null.
  assert.equal(alumni.body.data.kelas, null);
});

test('validasi field wajib berbeda untuk pelajar dan alumni', async () => {
  const tanpaKelas = await admin.request('/api/hall-of-fame', {
    method: 'POST',
    body: JSON.stringify(pelajarPayload({ slug: `${PREFIX}pelajar-tanpa-kelas`, urutan: 590, kelas: null })),
  });
  assert.equal(tanpaKelas.status, 400);
  assert.equal(tanpaKelas.body.code, 'validation_error');

  const tanpaTahun = await admin.request('/api/hall-of-fame', {
    method: 'POST',
    body: JSON.stringify(alumniPayload({ slug: `${PREFIX}alumni-tanpa-tahun`, urutan: 591, tahunLulus: null })),
  });
  assert.equal(tanpaTahun.status, 400);
  assert.equal(tanpaTahun.body.code, 'validation_error');
});

test('edit dan pergantian jenis profil membersihkan field lama', async () => {
  const created = await admin.request('/api/hall-of-fame', {
    method: 'POST',
    body: JSON.stringify(pelajarPayload({ slug: `${PREFIX}ganti-jenis`, urutan: 592 })),
  });
  assert.equal(created.status, 201, created.text);
  const id = created.body.data.id;

  const switched = await admin.request(`/api/hall-of-fame/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ jenisProfil: 'alumni', tahunLulus: 2019, jabatanSekarang: 'Backend Developer' }),
  });
  assert.equal(switched.status, 200, switched.text);
  assert.equal(switched.body.data.jenisProfil, 'alumni');
  assert.equal(switched.body.data.tahunLulus, 2019);
  assert.equal(switched.body.data.kelas, null);
  assert.equal(switched.body.data.prestasi, null);
  assert.equal(switched.body.data.aktivitasSekarang, null);
});

test('urutan unik: create duplikat ditolak 409, update milik sendiri boleh', async () => {
  const first = await admin.request('/api/hall-of-fame', {
    method: 'POST',
    body: JSON.stringify(pelajarPayload({ slug: `${PREFIX}urutan-1`, urutan: 593 })),
  });
  assert.equal(first.status, 201, first.text);

  const duplicate = await admin.request('/api/hall-of-fame', {
    method: 'POST',
    body: JSON.stringify(alumniPayload({ slug: `${PREFIX}urutan-2`, urutan: 593 })),
  });
  assert.equal(duplicate.status, 409, duplicate.text);
  assert.equal(duplicate.body.code, 'ORDER_ALREADY_USED');
  assert.match(duplicate.body.error, /Nomor urutan ini sudah digunakan/);

  const other = await admin.request('/api/hall-of-fame', {
    method: 'POST',
    body: JSON.stringify(alumniPayload({ slug: `${PREFIX}urutan-3`, urutan: 594 })),
  });
  assert.equal(other.status, 201, other.text);

  const clash = await admin.request(`/api/hall-of-fame/${other.body.data.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ urutan: 593 }),
  });
  assert.equal(clash.status, 409, clash.text);
  assert.equal(clash.body.code, 'ORDER_ALREADY_USED');

  const own = await admin.request(`/api/hall-of-fame/${first.body.data.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ urutan: 593, nama: `${PREFIX}Pelajar Diubah` }),
  });
  assert.equal(own.status, 200, own.text);
  assert.equal(own.body.data.nama, `${PREFIX}Pelajar Diubah`);
});

test('draft tidak tampil di endpoint publik, published tampil', async () => {
  await admin.request('/api/hall-of-fame', {
    method: 'POST',
    body: JSON.stringify(pelajarPayload({ slug: `${PREFIX}draft-pelajar`, urutan: 5050, status: 'draft' })),
  });

  const anonymous = makeClient();
  const res = await anonymous.request('/api/hall-of-fame?limit=100');
  assert.equal(res.status, 200);
  const slugs = res.body.data.map((row) => row.slug);
  assert.ok(!slugs.includes(`${PREFIX}draft-pelajar`), 'draft tidak boleh tampil publik');
  assert.ok(slugs.includes(`${PREFIX}alumni-contoh`), 'published harus tampil publik');
  // Urutan publik ascending.
  const publicOrder = res.body.data.map((row) => row.urutan);
  assert.deepEqual(publicOrder, [...publicOrder].sort((a, b) => a - b));

  const detail = await anonymous.request(`/api/hall-of-fame/${PREFIX}draft-pelajar`);
  assert.equal(detail.status, 404);
});

// ── Project Showcase: anggota proyek ──

function projectPayload(overrides = {}) {
  return {
    judul: `${PREFIX}Sistem Informasi Sekolah`,
    slug: `${PREFIX}sistem-informasi`,
    deskripsi: '<p>Deskripsi proyek</p>',
    ringkasan: 'Ringkasan proyek',
    namaTim: 'Flexbox',
    kategori: 'Aplikasi Web',
    status: 'published',
    urutan: 5001,
    members: [],
    ...overrides,
  };
}

test('membuat proyek dengan banyak anggota, urut berdasarkan urutan', async () => {
  const res = await admin.request('/api/admin/student-projects', {
    method: 'POST',
    body: JSON.stringify(projectPayload({
      members: [
        { nama: 'Ara', kelas: 'X PPLG 2', programKeahlian: 'RPL', urutan: 3 },
        { nama: 'Kiandra', kelas: 'X PPLG 1', programKeahlian: 'RPL', urutan: 1 },
        { nama: 'Reiner', kelas: 'X PPLG 1', programKeahlian: 'RPL', urutan: 2 },
      ],
    })),
  });
  assert.equal(res.status, 201, res.text);
  assert.deepEqual(res.body.data.members.map((member) => member.nama), ['Kiandra', 'Reiner', 'Ara']);
  assert.equal(res.body.data.namaTim, 'Flexbox');
});

test('validasi nama anggota kosong ditolak', async () => {
  const res = await admin.request('/api/admin/student-projects', {
    method: 'POST',
    body: JSON.stringify(projectPayload({
      slug: `${PREFIX}anggota-kosong`,
      members: [{ nama: '   ', kelas: 'X PPLG 1', programKeahlian: 'RPL', urutan: 1 }],
    })),
  });
  assert.equal(res.status, 400, res.text);
  assert.equal(res.body.code, 'validation_error');
});

test('update proyek mengganti anggota secara atomik (tambah, ubah, hapus, urut)', async () => {
  const created = await admin.request('/api/admin/student-projects', {
    method: 'POST',
    body: JSON.stringify(projectPayload({ slug: `${PREFIX}ubah-anggota`, members: [{ nama: 'Solo', kelas: 'X RPL 1', urutan: 1 }] })),
  });
  assert.equal(created.status, 201, created.text);
  const id = created.body.data.id;

  const updated = await admin.request(`/api/admin/student-projects/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(projectPayload({
      slug: `${PREFIX}ubah-anggota`,
      members: [
        { nama: 'Solo Diubah', kelas: 'XI RPL 1', urutan: 1 },
        { nama: 'Anggota Baru', kelas: 'X RPL 2', urutan: 2 },
      ],
    })),
  });
  assert.equal(updated.status, 200, updated.text);
  assert.deepEqual(updated.body.data.members.map((member) => member.nama), ['Solo Diubah', 'Anggota Baru']);
  assert.equal(updated.body.data.members[0].kelas, 'XI RPL 1');
});

test('menghapus proyek ikut menghapus anggota (cascade)', async () => {
  const created = await admin.request('/api/admin/student-projects', {
    method: 'POST',
    body: JSON.stringify(projectPayload({ slug: `${PREFIX}hapus-proyek`, members: [{ nama: 'A', urutan: 1 }, { nama: 'B', urutan: 2 }] })),
  });
  assert.equal(created.status, 201, created.text);
  const id = created.body.data.id;

  const removed = await admin.request(`/api/admin/student-projects/${id}`, { method: 'DELETE' });
  assert.equal(removed.status, 204);
  const left = await prisma.studentProjectMember.count({ where: { projectId: id } });
  assert.equal(left, 0);
});

test('draft proyek tidak tampil publik, published tampil beserta anggota', async () => {
  await admin.request('/api/admin/student-projects', {
    method: 'POST',
    body: JSON.stringify(projectPayload({ slug: `${PREFIX}proyek-draft`, status: 'draft', members: [{ nama: 'Draft', urutan: 1 }] })),
  });

  const anonymous = makeClient();
  const list = await anonymous.request('/api/student-projects?limit=100');
  assert.equal(list.status, 200);
  const slugs = list.body.data.map((row) => row.slug);
  assert.ok(!slugs.includes(`${PREFIX}proyek-draft`), 'proyek draft tidak boleh tampil publik');
  assert.ok(slugs.includes(`${PREFIX}sistem-informasi`), 'proyek published harus tampil');

  const detail = await anonymous.request(`/api/student-projects/${PREFIX}sistem-informasi`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.members.length, 3);

  const draftDetail = await anonymous.request(`/api/student-projects/${PREFIX}proyek-draft`);
  assert.equal(draftDetail.status, 404);
});

test('data proyek lama dengan namaSiswa tetap terbaca sebagai anggota', async () => {
  // Simulasi data legacy: proyek tanpa relasi anggota, hanya kolom nama_siswa.
  const legacy = await prisma.studentProject.create({
    data: {
      judul: `${PREFIX}Proyek Legacy`,
      slug: `${PREFIX}proyek-legacy`,
      deskripsi: '<p>Legacy</p>',
      namaSiswa: 'Siswa Legacy',
      kelas: 'XII RPL 1',
      programKeahlian: 'RPL',
      status: 'published',
      urutan: 5003,
    },
  });
  const anonymous = makeClient();
  const detail = await anonymous.request(`/api/student-projects/${PREFIX}proyek-legacy`);
  assert.equal(detail.status, 200, detail.text);
  assert.equal(detail.body.data.judul, `${PREFIX}Proyek Legacy`);
  assert.equal(detail.body.data.namaSiswa, 'Siswa Legacy');

  // PATCH dengan payload legacy membuat satu anggota dari namaSiswa.
  const patched = await admin.request(`/api/admin/student-projects/${legacy.id}`, {
    method: 'PATCH',
    body: JSON.stringify(projectPayload({ slug: `${PREFIX}proyek-legacy`, namaSiswa: 'Siswa Legacy', kelas: 'XII RPL 1', programKeahlian: 'RPL' })),
  });
  assert.equal(patched.status, 200, patched.text);
  assert.equal(patched.body.data.members.length, 1);
  assert.equal(patched.body.data.members[0].nama, 'Siswa Legacy');
});

// ── Regresi: URL gambar tersimpan, publish, edit parsial ──

test('unggah foto/logo Hall of Fame lalu publish dan edit tanpa kehilangan URL', async () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const uploadImage = async (name) => {
    const form = new FormData();
    form.append('file', new Blob([png], { type: 'image/png' }), name);
    const res = await admin.request('/api/uploads/content', { method: 'POST', body: form });
    assert.equal(res.status, 201, res.text);
    assert.match(res.body.url, /^https?:\/\/.+\/uploads\/content-images\/[0-9a-f-]+\.png$/);
    return res.body.url;
  };
  const fotoUrl = await uploadImage('alumni.png');
  const logoInstansiUrl = await uploadImage('logo.png');
  const created = await admin.request('/api/hall-of-fame', {
    method: 'POST',
    body: JSON.stringify(alumniPayload({
      slug: `${PREFIX}alumni-gambar`, urutan: 596, status: 'draft', fotoUrl, logoInstansiUrl,
    })),
  });
  assert.equal(created.status, 201, created.text);
  assert.equal(created.body.data.fotoUrl, fotoUrl);
  assert.equal(created.body.data.logoInstansiUrl, logoInstansiUrl);

  const published = await admin.request(`/api/hall-of-fame/${created.body.data.id}`, {
    method: 'PATCH', body: JSON.stringify({ status: 'published' }),
  });
  assert.equal(published.status, 200, published.text);
  assert.equal(published.body.data.fotoUrl, fotoUrl);
  assert.equal(published.body.data.logoInstansiUrl, logoInstansiUrl);

  const publicDetail = await makeClient().request(`/api/hall-of-fame/${PREFIX}alumni-gambar`);
  assert.equal(publicDetail.status, 200, publicDetail.text);
  assert.equal(publicDetail.body.data.fotoUrl, fotoUrl);
  assert.equal(publicDetail.body.data.logoInstansiUrl, logoInstansiUrl);

  const edited = await admin.request(`/api/hall-of-fame/${created.body.data.id}`, {
    method: 'PATCH', body: JSON.stringify({ deskripsi: '<p>Deskripsi diubah</p>' }),
  });
  assert.equal(edited.status, 200, edited.text);
  assert.equal(edited.body.data.fotoUrl, fotoUrl);
  assert.equal(edited.body.data.logoInstansiUrl, logoInstansiUrl);

  const cleared = await admin.request(`/api/hall-of-fame/${created.body.data.id}`, {
    method: 'PATCH', body: JSON.stringify({ fotoUrl: null, logoInstansiUrl: null }),
  });
  assert.equal(cleared.status, 200, cleared.text);
  assert.equal(cleared.body.data.fotoUrl, null);
  assert.equal(cleared.body.data.logoInstansiUrl, null);
});

test('PATCH parsial proyek mempertahankan thumbnail, gambar utama, galeri, dan anggota', async () => {
  const created = await admin.request('/api/admin/student-projects', {
    method: 'POST',
    body: JSON.stringify(projectPayload({
      slug: `${PREFIX}proyek-gambar`,
      thumbnailUrl: 'https://cdn.example.test/thumbnail.jpg',
      gambarUtamaUrl: 'https://cdn.example.test/utama.jpg',
      programKeahlian: 'TKJ',
      images: [
        { imageUrl: 'https://cdn.example.test/galeri-1.jpg', altText: 'Satu', urutan: 0 },
        { imageUrl: 'https://cdn.example.test/galeri-2.jpg', altText: 'Dua', urutan: 1 },
      ],
      members: [{ nama: 'Kiandra', kelas: 'XII', programKeahlian: 'TKJ', urutan: 0 }],
    })),
  });
  assert.equal(created.status, 201, created.text);
  // Label lama TKJ dinormalkan ke TKJT, termasuk program anggota.
  assert.equal(created.body.data.programKeahlian, 'TKJT');
  assert.equal(created.body.data.members[0].programKeahlian, 'TKJT');

  const edited = await admin.request(`/api/admin/student-projects/${created.body.data.id}`, {
    method: 'PATCH', body: JSON.stringify({ ringkasan: 'Ringkasan diubah.' }),
  });
  assert.equal(edited.status, 200, edited.text);
  assert.equal(edited.body.data.thumbnailUrl, 'https://cdn.example.test/thumbnail.jpg');
  assert.equal(edited.body.data.gambarUtamaUrl, 'https://cdn.example.test/utama.jpg');
  assert.deepEqual(edited.body.data.images.map((image) => image.imageUrl), ['https://cdn.example.test/galeri-1.jpg', 'https://cdn.example.test/galeri-2.jpg']);
  assert.equal(edited.body.data.members[0].nama, 'Kiandra');

  const thumbnailOnly = await admin.request(`/api/admin/student-projects/${created.body.data.id}`, {
    method: 'PATCH', body: JSON.stringify({ thumbnailUrl: 'https://cdn.example.test/thumbnail-baru.jpg' }),
  });
  assert.equal(thumbnailOnly.status, 200, thumbnailOnly.text);
  assert.equal(thumbnailOnly.body.data.thumbnailUrl, 'https://cdn.example.test/thumbnail-baru.jpg');
  assert.equal(thumbnailOnly.body.data.gambarUtamaUrl, 'https://cdn.example.test/utama.jpg');
  assert.equal(thumbnailOnly.body.data.images.length, 2);
});

test('hapus eksplisit satu gambar/galeri tidak menghapus gambar lain', async () => {
  const created = await admin.request('/api/admin/student-projects', {
    method: 'POST',
    body: JSON.stringify(projectPayload({
      slug: `${PREFIX}proyek-hapus-gambar`,
      thumbnailUrl: 'https://cdn.example.test/thumb.jpg',
      gambarUtamaUrl: 'https://cdn.example.test/main.jpg',
      images: [
        { imageUrl: 'https://cdn.example.test/g1.jpg', urutan: 0 },
        { imageUrl: 'https://cdn.example.test/g2.jpg', urutan: 1 },
        { imageUrl: 'https://cdn.example.test/g3.jpg', urutan: 2 },
      ],
    })),
  });
  assert.equal(created.status, 201, created.text);
  const id = created.body.data.id;

  // Ganti hanya gambar utama: thumbnail & galeri tidak berubah.
  const mainOnly = await admin.request(`/api/admin/student-projects/${id}`, {
    method: 'PATCH', body: JSON.stringify({ gambarUtamaUrl: 'https://cdn.example.test/main-baru.jpg' }),
  });
  assert.equal(mainOnly.status, 200, mainOnly.text);
  assert.equal(mainOnly.body.data.gambarUtamaUrl, 'https://cdn.example.test/main-baru.jpg');
  assert.equal(mainOnly.body.data.thumbnailUrl, 'https://cdn.example.test/thumb.jpg');
  assert.equal(mainOnly.body.data.images.length, 3);

  // Hapus satu gambar galeri: sisa dua tetap, thumbnail & gambar utama tetap.
  const removeOne = await admin.request(`/api/admin/student-projects/${id}`, {
    method: 'PATCH', body: JSON.stringify({ images: created.body.data.images.filter((image) => image.imageUrl !== 'https://cdn.example.test/g2.jpg').map(({ imageUrl, altText, urutan }) => ({ imageUrl, altText, urutan })) }),
  });
  assert.equal(removeOne.status, 200, removeOne.text);
  assert.deepEqual(removeOne.body.data.images.map((image) => image.imageUrl), ['https://cdn.example.test/g1.jpg', 'https://cdn.example.test/g3.jpg']);
  assert.equal(removeOne.body.data.thumbnailUrl, 'https://cdn.example.test/thumb.jpg');

  // Hapus thumbnail eksplisit: hanya thumbnail menjadi null.
  const clearThumb = await admin.request(`/api/admin/student-projects/${id}`, {
    method: 'PATCH', body: JSON.stringify({ thumbnailUrl: null }),
  });
  assert.equal(clearThumb.status, 200, clearThumb.text);
  assert.equal(clearThumb.body.data.thumbnailUrl, null);
  assert.equal(clearThumb.body.data.gambarUtamaUrl, 'https://cdn.example.test/main-baru.jpg');
  assert.equal(clearThumb.body.data.images.length, 2);

  const clearGallery = await admin.request(`/api/admin/student-projects/${id}`, {
    method: 'PATCH', body: JSON.stringify({ images: [] }),
  });
  assert.equal(clearGallery.status, 200, clearGallery.text);
  assert.equal(clearGallery.body.data.images.length, 0);
  assert.equal(clearGallery.body.data.gambarUtamaUrl, 'https://cdn.example.test/main-baru.jpg');
});
