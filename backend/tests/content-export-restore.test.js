// Tes restore SQL pada database uji TERPISAH.
//
// Membangun SQL lewat serializer, membuat tabel kosong dengan schema kompatibel
// di database test, menjalankan SQL tersebut, lalu memverifikasi isinya.
//
// Pengaman: hanya berjalan bila host database lokal dan nama database berakhiran
// "_test". Tidak pernah menyentuh database produksi. Untuk melewati (mis. di CI
// tanpa MySQL), set CONTENT_EXPORT_RESTORE_SKIP=true.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import { serializeSql } from '../src/services/contentExport/sqlSerializer.js';

const TABLES = ['prestasi', 'berita', 'pengumuman', 'bkk', 'events'];

const beritaRow = {
  id: '11111111-1111-4111-8111-111111111111',
  judul: "Judul 'Istimewa' \\ backslash",
  slug: 'judul-istimewa-123',
  ringkasan: 'Ringkasan <b>&</b> 🎉 dengan newline\ndan tab\t',
  konten: "<p>Konten 'petik' & \\garis\\</p>\n<p>Baris kedua 🎊</p>",
  gambarUrl: null,
  penulis: 'Admin Sekolah',
  status: 'published',
  createdAt: new Date('2099-01-05T02:00:00.000Z'),
  updatedAt: new Date('2099-01-06T02:00:00.000Z'),
};
const pengumumanRow = {
  id: '22222222-2222-4222-8222-222222222222',
  judul: 'Pengumuman Null',
  slug: 'pengumuman-null-456',
  ringkasan: null,
  konten: '<p>Konten</p>',
  gambarUrl: null,
  status: 'draft',
  tanggal: null,
  createdAt: new Date('2099-02-10T02:00:00.000Z'),
  updatedAt: new Date('2099-02-10T02:00:00.000Z'),
};
const bkkRow = {
  id: '33333333-3333-4333-8333-333333333333',
  perusahaan: 'PT Contoh "Sejahtera"',
  posisi: 'Web Developer',
  deskripsi: '<p>Lowongan</p>',
  lokasi: 'Purwokerto',
  tipePekerjaan: 'Full-time',
  deadline: new Date('2099-03-31T00:00:00.000Z'),
  status: 'aktif',
  linkPendaftaran: 'https://example.test/apply',
  logoUrl: null,
  createdAt: new Date('2099-03-01T02:00:00.000Z'),
  updatedAt: new Date('2099-03-01T02:00:00.000Z'),
};
const eventRow = {
  id: '44444444-4444-4444-8444-444444444444',
  judul: 'Awal PKL',
  ringkasan: 'Kegiatan awal PKL',
  deskripsi: '<p>Deskripsi</p>',
  kategori: 'awal_pkl',
  tanggalMulai: new Date('2099-07-01T00:00:00.000Z'),
  waktuMulai: '07:00',
  tanggalSelesai: new Date('2099-07-10T00:00:00.000Z'),
  waktuSelesai: '12:00',
  lokasi: 'Lapangan',
  penyelenggara: 'Sekolah',
  gambarUrl: null,
  linkInformasi: null,
  status: 'published',
  createdAt: new Date('2099-06-01T02:00:00.000Z'),
  updatedAt: new Date('2099-06-01T02:00:00.000Z'),
};
const prestasiRow = {
  id: '55555555-5555-4555-8555-555555555555',
  judul: 'Tim Robotika Juara 1',
  slug: 'tim-robotika-juara-1',
  kategori: 'Web Technology',
  deskripsi: "Prestasi 'nasional' & 🏆\nbaris dua",
  tingkat: 'Nasional',
  instagramUrl: 'https://instagram.com/p/contoh',
  gambarUrl: null,
  tanggal: new Date('2099-05-11T00:00:00.000Z'),
  status: 'published',
  createdAt: new Date('2099-05-12T02:00:00.000Z'),
  updatedAt: new Date('2099-05-13T02:00:00.000Z'),
};

const DDL = {
  prestasi: `CREATE TABLE prestasi (
    id CHAR(36) NOT NULL PRIMARY KEY,
    judul VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL,
    kategori VARCHAR(120) NULL,
    deskripsi TEXT NOT NULL,
    gambar_url VARCHAR(2048) NULL,
    instagram_url VARCHAR(2048) NULL,
    tingkat VARCHAR(120) NULL,
    tanggal DATETIME(3) NULL,
    status ENUM('draft','published') NOT NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  berita: `CREATE TABLE berita (
    id CHAR(36) NOT NULL PRIMARY KEY,
    judul VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL,
    ringkasan TEXT NULL,
    konten LONGTEXT NOT NULL,
    gambar_url VARCHAR(2048) NULL,
    penulis VARCHAR(180) NULL,
    status ENUM('draft','published') NOT NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  pengumuman: `CREATE TABLE pengumuman (
    id CHAR(36) NOT NULL PRIMARY KEY,
    judul VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL,
    ringkasan TEXT NULL,
    konten LONGTEXT NOT NULL,
    gambar_url VARCHAR(2048) NULL,
    status ENUM('draft','published') NOT NULL,
    tanggal DATETIME(3) NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  bkk: `CREATE TABLE bkk (
    id CHAR(36) NOT NULL PRIMARY KEY,
    perusahaan VARCHAR(255) NOT NULL,
    posisi VARCHAR(255) NOT NULL,
    deskripsi TEXT NULL,
    lokasi VARCHAR(255) NULL,
    tipe_pekerjaan VARCHAR(100) NULL,
    deadline DATETIME(3) NULL,
    status ENUM('aktif','ditutup') NOT NULL,
    link_pendaftaran VARCHAR(2048) NULL,
    logo_url VARCHAR(2048) NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  events: `CREATE TABLE events (
    id CHAR(36) NOT NULL PRIMARY KEY,
    judul VARCHAR(180) NOT NULL,
    ringkasan VARCHAR(500) NOT NULL,
    deskripsi TEXT NOT NULL,
    kategori ENUM('kegiatan','akademik','lomba','karier','lainnya','awal-pkl','penilaian-siswa','libur-akhir-semester','cuti-bersama','libur-tahun-pelajaran','hari-pertama-sekolah','upacara-nasional','hut-smk','libur-ramadhan','perkiraan-kelulusan') NOT NULL,
    tanggal_mulai DATE NOT NULL,
    waktu_mulai VARCHAR(8) NULL,
    tanggal_selesai DATE NULL,
    waktu_selesai VARCHAR(8) NULL,
    lokasi VARCHAR(240) NOT NULL,
    penyelenggara VARCHAR(160) NOT NULL,
    gambar_url VARCHAR(2048) NULL,
    link_informasi VARCHAR(2048) NULL,
    status ENUM('draft','published') NOT NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
};

function testDbConfig() {
  const base = process.env.DATABASE_URL;
  if (!base) return null;
  let url;
  try { url = new URL(base); } catch { return null; }
  const host = url.hostname.toLowerCase();
  const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
  if (!localHosts.has(host)) return null;

  const name = process.env.EXPORT_RESTORE_TEST_DB || 'smk_telkom_purwokerto_test';
  // Hanya nama database uji yang berakhiran _test yang boleh dipakai.
  if (!name.endsWith('_test')) return null;

  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: name,
    multipleStatements: true,
    charset: 'utf8mb4',
  };
}

// Membuat database uji bila belum ada. Hanya untuk nama yang berakhiran _test
// pada host lokal, sehingga tidak mungkin mengenai database produksi.
async function ensureTestDatabase(config) {
  const admin = await mysql.createConnection({
    host: config.host, port: config.port, user: config.user, password: config.password, charset: 'utf8mb4',
  });
  try {
    await admin.query(`CREATE DATABASE IF NOT EXISTS \`${config.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await admin.end();
  }
}

test('SQL export dapat di-restore ke database uji terpisah', async (t) => {
  if (process.env.CONTENT_EXPORT_RESTORE_SKIP === 'true') {
    t.skip('CONTENT_EXPORT_RESTORE_SKIP=true');
    return;
  }
  const config = testDbConfig();
  if (!config) {
    t.skip('Database uji restore tidak tersedia atau bukan lokal/_test.');
    return;
  }

  let connection;
  let dbUnavailable = false;
  try {
    // Buat database uji bila belum ada (hanya nama *_test pada host lokal).
    await ensureTestDatabase(config);
    connection = await mysql.createConnection(config);
  } catch (error) {
    dbUnavailable = true;
    // Jangan memalsukan hasil: database uji tidak dapat dipakai, jadi tes
    // dilewati secara eksplisit dengan alasan yang jelas.
    process.stderr.write(`[restore] database uji "${config.database}" tidak tersedia: ${error.message}\n`);
  }

  if (dbUnavailable) {
    t.skip(`Database uji restore "${config.database}" tidak tersedia (${config.user}@${config.host}).`);
    return;
  }

  const sql = serializeSql({
    rowsByCategory: { prestasi: [prestasiRow], berita: [beritaRow], pengumuman: [pengumumanRow], bkk: [bkkRow], events: [eventRow] },
    categories: ['prestasi', 'berita', 'pengumuman', 'bkk', 'events'],
    filters: { status: 'all', dateFrom: null, dateTo: null },
    exportedAt: new Date('2099-01-01T00:00:00.000Z'),
  });

  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of TABLES) await connection.query(`DROP TABLE IF EXISTS \`${table}\``);
    for (const table of TABLES) await connection.query(DDL[table]);

    // Jalankan seluruh dump hasil serializer apa adanya.
    await connection.query(sql);

    const [[prestasiCount]] = await connection.query('SELECT COUNT(*) AS n FROM prestasi');
    const [[beritaCount]] = await connection.query('SELECT COUNT(*) AS n FROM berita');
    const [[pengumumanCount]] = await connection.query('SELECT COUNT(*) AS n FROM pengumuman');
    const [[bkkCount]] = await connection.query('SELECT COUNT(*) AS n FROM bkk');
    const [[eventCount]] = await connection.query('SELECT COUNT(*) AS n FROM events');
    assert.equal(Number(prestasiCount.n), 1);
    assert.equal(Number(beritaCount.n), 1);
    assert.equal(Number(pengumumanCount.n), 1);
    assert.equal(Number(bkkCount.n), 1);
    assert.equal(Number(eventCount.n), 1);

    const [[prestasi]] = await connection.query("SELECT kategori, deskripsi, tingkat, instagram_url, DATE_FORMAT(tanggal, '%Y-%m-%d') AS t FROM prestasi");
    assert.equal(prestasi.kategori, 'Web Technology', 'kategori Prestasi teks bebas tetap utuh');
    assert.equal(prestasi.deskripsi, prestasiRow.deskripsi, 'kutip, emoji, newline utuh');
    assert.equal(prestasi.tingkat, 'Nasional');
    assert.equal(prestasi.instagram_url, 'https://instagram.com/p/contoh');
    assert.equal(prestasi.t, '2099-05-11');

    const [[berita]] = await connection.query('SELECT judul, ringkasan, konten, gambar_url FROM berita');
    assert.equal(berita.judul, beritaRow.judul, 'kutip dan backslash utuh');
    assert.equal(berita.ringkasan, beritaRow.ringkasan, 'unicode, emoji, newline, tab utuh');
    assert.equal(berita.konten, beritaRow.konten);
    assert.equal(berita.gambar_url, null, 'NULL tetap NULL');

    const [[pengumuman]] = await connection.query('SELECT ringkasan, tanggal FROM pengumuman');
    assert.equal(pengumuman.ringkasan, null);
    assert.equal(pengumuman.tanggal, null);

    const [[bkk]] = await connection.query("SELECT deadline, status, DATE_FORMAT(deadline, '%Y-%m-%d %H:%i:%s') AS d FROM bkk");
    assert.equal(bkk.status, 'aktif');
    assert.equal(bkk.d, '2099-03-31 00:00:00', 'DateTime tetap waktu UTC');

    const [[event]] = await connection.query("SELECT kategori, DATE_FORMAT(tanggal_mulai, '%Y-%m-%d') AS mulai FROM events");
    assert.equal(event.kategori, 'awal-pkl', 'nilai enum database memakai hyphen');
    assert.equal(event.mulai, '2099-07-01');
  } finally {
    for (const table of TABLES) {
      await connection.query(`DROP TABLE IF EXISTS \`${table}\``).catch(() => {});
    }
    await connection.end();
  }
});