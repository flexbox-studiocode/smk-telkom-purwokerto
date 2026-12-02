// Tes serializer export konten: SQL escaping, JSON, Markdown ZIP, dan WXR XML.
// Semua fungsi murni memakai fixture in-memory (tanpa database), sehingga tidak
// memerlukan DATABASE_URL maupun server berjalan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { inflateRawSync } from 'node:zlib';
import { serializeSql } from '../src/services/contentExport/sqlSerializer.js';
import { serializeJson } from '../src/services/contentExport/jsonSerializer.js';
import { serializeMarkdownZip } from '../src/services/contentExport/markdownSerializer.js';
import { serializeWordPressWxr } from '../src/services/contentExport/wordpressWxrSerializer.js';
import { createZip, crc32 } from '../src/services/contentExport/zipWriter.js';
import { buildWhere } from '../src/services/contentExport/filters.js';
import { CATEGORY_DEFINITIONS } from '../src/services/contentExport/models.js';
import { jakartaCompactTimestamp } from '../src/utils/date.js';

const exportedAt = new Date('2026-12-02T03:04:05.000Z');
const filters = { status: 'all', dateFrom: null, dateTo: null };

// Fixture sengaja memuat karakter bermasalah: kutip tunggal, backslash, baris
// baru, HTML, unicode, emoji, dan nilai NULL.
const beritaRow = {
  id: '11111111-1111-4111-8111-111111111111',
  judul: "Judul 'Istimewa' dengan \\ backslash",
  slug: 'judul-istimewa-123',
  ringkasan: 'Ringkasan <b>berita</b> & emoji 🎉',
  konten: "<p>Baris satu</p>\n<p>Baris dua dengan 'petik' & \\garis miring\\</p>",
  gambarUrl: 'https://example.test/gambar.jpg',
  penulis: 'Admin Sekolah',
  status: 'published',
  createdAt: new Date('2026-01-05T02:00:00.000Z'),
  updatedAt: new Date('2026-01-06T02:00:00.000Z'),
};

const pengumumanRow = {
  id: '22222222-2222-4222-8222-222222222222',
  judul: 'Pengumuman Draft',
  slug: 'pengumuman-draft-456',
  ringkasan: null,
  konten: '<p>Isi pengumuman</p>',
  gambarUrl: null,
  status: 'draft',
  tanggal: null,
  createdAt: new Date('2026-02-10T02:00:00.000Z'),
  updatedAt: new Date('2026-02-10T02:00:00.000Z'),
};

const bkkRow = {
  id: '33333333-3333-4333-8333-333333333333',
  perusahaan: 'PT Contoh "Sejahtera"',
  posisi: 'Web Developer',
  deskripsi: '<p>Lowongan kerja</p>',
  lokasi: 'Purwokerto',
  tipePekerjaan: 'Full-time',
  deadline: new Date('2026-03-31T00:00:00.000Z'),
  status: 'aktif',
  linkPendaftaran: 'https://example.test/apply',
  logoUrl: null,
  createdAt: new Date('2026-03-01T02:00:00.000Z'),
  updatedAt: new Date('2026-03-01T02:00:00.000Z'),
};

const eventRow = {
  id: '44444444-4444-4444-8444-444444444444',
  judul: 'Awal PKL',
  ringkasan: 'Kegiatan awal PKL',
  deskripsi: '<p>Deskripsi acara</p>',
  // Prisma mengembalikan identifier enum underscore; serializer DB harus hyphen.
  kategori: 'awal_pkl',
  tanggalMulai: new Date('2026-07-01T00:00:00.000Z'),
  waktuMulai: '07:00',
  tanggalSelesai: new Date('2026-07-10T00:00:00.000Z'),
  waktuSelesai: '12:00',
  lokasi: 'Lapangan Sekolah',
  penyelenggara: 'SMK Telkom Purwokerto',
  gambarUrl: null,
  linkInformasi: null,
  status: 'published',
  createdAt: new Date('2026-06-01T02:00:00.000Z'),
  updatedAt: new Date('2026-06-01T02:00:00.000Z'),
};

const rowsByCategory = {
  berita: [beritaRow],
  pengumuman: [pengumumanRow],
  bkk: [bkkRow],
  events: [eventRow],
};
const allCategories = ['berita', 'pengumuman', 'bkk', 'events'];

// ── SQL ──

test('serializeSql menulis SET NAMES, transaksi, kolom eksplisit, dan escape benar', () => {
  const sql = serializeSql({ rowsByCategory, categories: allCategories, filters, exportedAt });
  assert.match(sql, /SET NAMES utf8mb4;/);
  assert.match(sql, /START TRANSACTION;/);
  assert.match(sql, /COMMIT;/);
  assert.match(sql, /INSERT INTO `berita` \(`id`, `judul`, `slug`, `ringkasan`, `konten`, `gambar_url`, `penulis`, `status`, `created_at`, `updated_at`\)/);
  // Tidak ada SELECT * / REPLACE INTO / DROP.
  assert.doesNotMatch(sql, /SELECT \*/i);
  assert.doesNotMatch(sql, /REPLACE INTO/i);
  assert.doesNotMatch(sql, /^\s*DROP\s+(TABLE|DATABASE)/im);
  // Kutip tunggal di-escape menjadi dua kutip.
  assert.ok(sql.includes("Judul ''Istimewa'' dengan"));
  // Backslash di-escape menjadi dua backslash.
  assert.ok(sql.includes('\\\\ backslash'));
  // Null ditulis NULL.
  assert.ok(sql.includes('NULL'));
  // Emoji dan unicode tetap utuh.
  assert.ok(sql.includes('🎉'));
});

test('serializeSql memakai nilai enum Event dari database (hyphen)', () => {
  const sql = serializeSql({ rowsByCategory: { events: [eventRow] }, categories: ['events'], filters, exportedAt });
  assert.ok(sql.includes("'awal-pkl'"), 'kategori harus berupa nilai kolom database');
  assert.doesNotMatch(sql, /'awal_pkl'/);
});

test('serializeSql hanya menulis kategori yang dipilih', () => {
  const sql = serializeSql({ rowsByCategory, categories: ['berita'], filters, exportedAt });
  assert.match(sql, /INSERT INTO `berita`/);
  assert.doesNotMatch(sql, /INSERT INTO `pengumuman`/);
  assert.doesNotMatch(sql, /INSERT INTO `bkk`/);
  assert.doesNotMatch(sql, /INSERT INTO `events`/);
});

// ── JSON ──

test('serializeJson menghasilkan struktur berversi dan dapat diparse', () => {
  const json = JSON.parse(serializeJson({ rowsByCategory, categories: allCategories, filters, exportedAt }));
  assert.equal(json.format, 'smktelkom-content-export');
  assert.equal(json.version, 1);
  assert.equal(json.exportedAt, exportedAt.toISOString());
  assert.deepEqual(json.data.berita, [{
    id: beritaRow.id,
    judul: beritaRow.judul,
    slug: beritaRow.slug,
    ringkasan: beritaRow.ringkasan,
    konten: beritaRow.konten,
    gambarUrl: beritaRow.gambarUrl,
    penulis: beritaRow.penulis,
    status: 'published',
    createdAt: '2026-01-05T02:00:00.000Z',
    updatedAt: '2026-01-06T02:00:00.000Z',
  }]);
  // Null tetap null.
  assert.equal(json.data.pengumuman[0].ringkasan, null);
  assert.equal(json.data.pengumuman[0].tanggal, null);
  // Enum kategori Event dinormalisasi ke bentuk API (hyphen).
  assert.equal(json.data.events[0].kategori, 'awal-pkl');
  // Metadata benar.
  assert.equal(json.metadata.totalRecords, 4);
  assert.deepEqual(json.metadata.counts, { bkk: 1, berita: 1, pengumuman: 1, events: 1 });
  // Emoji utuh.
  assert.ok(json.data.berita[0].ringkasan.includes('🎉'));
});

test('serializeJson tidak membocorkan field di luar allowlist', () => {
  const leaky = { ...beritaRow, passwordHash: 'secret', tokenHash: 'x', email: 'a@b.c' };
  const json = JSON.parse(serializeJson({ rowsByCategory: { berita: [leaky] }, categories: ['berita'], filters, exportedAt }));
  const record = json.data.berita[0];
  assert.equal(record.passwordHash, undefined);
  assert.equal(record.tokenHash, undefined);
  assert.equal(record.email, undefined);
});

// ── Markdown ZIP ──

// Pembaca ZIP minimal untuk memverifikasi struktur keluaran.
function readZip(buffer) {
  const entries = [];
  // Cari End of Central Directory.
  let eocd = -1;
  for (let i = buffer.length - 22; i >= 0; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  assert.notEqual(eocd, -1, 'EOCD tidak ditemukan');
  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i += 1) {
    assert.equal(buffer.readUInt32LE(offset), 0x02014b50, 'central header signature');
    const method = buffer.readUInt16LE(offset + 10);
    const crc = buffer.readUInt32LE(offset + 16);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
    // Local header -> data.
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const raw = buffer.subarray(dataStart, dataStart + compressedSize);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    assert.equal(crc32(data), crc, `CRC cocok untuk ${name}`);
    entries.push({ name, data: data.toString('utf8') });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

test('zipWriter membuat arsip yang bisa dibaca ulang', () => {
  const zip = createZip([{ name: 'a.txt', data: 'halo' }, { name: 'dir/b.txt', data: '🎉' }]);
  const entries = readZip(zip);
  assert.deepEqual(entries.map((e) => e.name), ['a.txt', 'dir/b.txt']);
  assert.equal(entries[0].data, 'halo');
  assert.equal(entries[1].data, '🎉');
});

test('zipWriter menolak nama entri dengan path traversal', () => {
  assert.throws(() => createZip([{ name: '../evil.md', data: 'x' }]), /tidak boleh/);
  assert.throws(() => createZip([{ name: '/abs.md', data: 'x' }]), /tidak boleh/);
});

test('serializeMarkdownZip berisi manifest dan satu .md per record', () => {
  const zip = serializeMarkdownZip({ rowsByCategory, categories: allCategories, filters, exportedAt });
  const entries = readZip(zip);
  const names = entries.map((e) => e.name);
  assert.ok(names.includes('smktelkom-export/manifest.json'));
  assert.ok(names.some((n) => n.startsWith('smktelkom-export/berita/') && n.endsWith('.md')));
  assert.ok(names.some((n) => n.startsWith('smktelkom-export/pengumuman/') && n.endsWith('.md')));
  assert.ok(names.some((n) => n.startsWith('smktelkom-export/bkk/') && n.endsWith('.md')));
  assert.ok(names.some((n) => n.startsWith('smktelkom-export/events/') && n.endsWith('.md')));
  // Tidak ada entri yang membawa ".." atau absolut.
  for (const name of names) {
    assert.ok(!name.includes('..'), `${name} tidak boleh mengandung ..`);
    assert.ok(!name.startsWith('/'), `${name} tidak boleh absolut`);
  }
  const manifest = JSON.parse(entries.find((e) => e.name.endsWith('manifest.json')).data);
  assert.equal(manifest.files.length, 4);
  assert.equal(manifest.counts.berita, 1);
});

test('Setiap markdown memiliki frontmatter YAML valid dan konten utuh', () => {
  const zip = serializeMarkdownZip({ rowsByCategory, categories: allCategories, filters, exportedAt });
  const entries = readZip(zip);
  const beritaMd = entries.find((e) => e.name.includes('/berita/')).data;
  assert.match(beritaMd, /^---\n/);
  const end = beritaMd.indexOf('\n---\n');
  assert.ok(end > 0, 'frontmatter harus ditutup');
  const yaml = beritaMd.slice(4, end);
  for (const line of yaml.split('\n')) {
    assert.match(line, /^[a-z_]+: /, `baris frontmatter tidak valid: ${line}`);
  }
  assert.ok(beritaMd.includes('Judul \'Istimewa\' dengan \\ backslash'), 'judul asli tetap utuh');
  assert.ok(beritaMd.includes('Baris satu'), 'konten utuh');
  // Event menampilkan kategori API (hyphen), bukan enum Prisma.
  const eventMd = entries.find((e) => e.name.includes('/events/')).data;
  assert.ok(eventMd.includes('awal-pkl'));
});

// ── WordPress WXR ──

// Parser XML minimal: memastikan tag seimbang dan teks di-escape.
function assertWellFormedXml(xml) {
  const tagRe = /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+="[^"]*")*)\s*(\/?)>|<\?[^>]*\?>|<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->/g;
  const stack = [];
  let last = 0;
  let match;
  // eslint-disable-next-line no-cond-assign
  while ((match = tagRe.exec(xml)) !== null) {
    const text = xml.slice(last, match.index);
    if (/</.test(text)) throw new Error(`Teks mengandung "<" mentah: ${text.slice(0, 40)}`);
    if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(text)) throw new Error(`Ampersand tidak ter-escape: ${text.slice(0, 40)}`);
    last = tagRe.lastIndex;
    if (match[0].startsWith('<?') || match[0].startsWith('<!--') || match[0].startsWith('<![CDATA[')) continue; // eslint-disable-line no-continue
    if (match[4] === '/') continue; // eslint-disable-line no-continue
    if (match[1] === '/') {
      const top = stack.pop();
      if (top !== match[2]) throw new Error(`Tag tidak cocok: </${match[2]}> vs <${top}>`);
    } else {
      stack.push(match[2]);
    }
  }
  if (stack.length) throw new Error(`Tag belum ditutup: ${stack.join(',')}`);
}

test('serializeWordPressWxr membentuk dokumen XML well-formed dengan namespace WXR', () => {
  const xml = serializeWordPressWxr({ rowsByCategory, categories: allCategories, filters: filters, exportedAt });
  assertWellFormedXml(xml);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8" \?>/);
  assert.match(xml, /<rss version="2\.0"/);
  assert.match(xml, /xmlns:wp="http:\/\/wordpress\.org\/export\/1\.2\/"/);
  assert.match(xml, /xmlns:content="http:\/\/purl\.org\/rss\/1\.0\/modules\/content\/"/);
  assert.match(xml, /xmlns:excerpt="http:\/\/wordpress\.org\/export\/1\.2\/excerpt\/"/);
  assert.match(xml, /<wp:wxr_version>1\.2<\/wp:wxr_version>/);
  assert.equal((xml.match(/<item>/g) || []).length, 4);
  assert.equal((xml.match(/<wp:post_type><!\[CDATA\[post\]\]><\/wp:post_type>/g) || []).length, 4);
});

test('serializeWordPressWxr mempertahankan status, slug, dan tanggal', () => {
  const xml = serializeWordPressWxr({ rowsByCategory, categories: ['berita', 'pengumuman'], filters, exportedAt });
  // Berita published -> publish, pengumuman draft -> draft.
  assert.match(xml, /<wp:post_status><!\[CDATA\[publish\]\]><\/wp:post_status>/);
  assert.match(xml, /<wp:post_status><!\[CDATA\[draft\]\]><\/wp:post_status>/);
  assert.match(xml, /<wp:post_name><!\[CDATA\[judul-istimewa-123\]\]><\/wp:post_name>/);
  // wp:post_date memakai waktu Asia/Jakarta (01-05 02:00Z -> 09:00 Jakarta).
  assert.match(xml, /<wp:post_date><!\[CDATA\[2026-01-05 09:00:00\]\]><\/wp:post_date>/);
  assert.match(xml, /<wp:post_date_gmt><!\[CDATA\[2026-01-05 02:00:00\]\]><\/wp:post_date_gmt>/);
});

test('serializeWordPressWxr meng-escape karakter khusus dan membelah CDATA', () => {
  const row = { ...beritaRow, konten: '<p>a ]]> b</p>', judul: 'A & B < C' };
  const xml = serializeWordPressWxr({ rowsByCategory: { berita: [row] }, categories: ['berita'], filters, exportedAt });
  assertWellFormedXml(xml);
  assert.ok(xml.includes('A &amp; B &lt; C'));
  assert.ok(xml.includes(']]]]><![CDATA[>'), 'urutan ]]> dipecah agar CDATA tetap valid');
  assert.ok(!xml.includes('<p>a ]]> b</p>'), 'urutan ]]> mentah tidak boleh muncul');
});

test('BKK diekspor sebagai publish dengan status asli di postmeta', () => {
  const xml = serializeWordPressWxr({ rowsByCategory: { bkk: [bkkRow] }, categories: ['bkk'], filters, exportedAt });
  assertWellFormedXml(xml);
  assert.match(xml, /<wp:post_status><!\[CDATA\[publish\]\]><\/wp:post_status>/);
  assert.ok(xml.includes('smktelkom_bkk_status'));
  assert.ok(xml.includes('aktif'));
  assert.ok(xml.includes('<category domain="category" nicename="bkk">'));
});

// ── Filter tanggal ──

test('buildWhere memakai kolom tanggal yang tepat per model', () => {
  const pengumuman = buildWhere(CATEGORY_DEFINITIONS.pengumuman, { status: 'all', dateFrom: '2026-01-01', dateTo: '2026-01-31' });
  assert.ok(pengumuman.OR, 'pengumuman memakai OR tanggal/createdAt');
  assert.ok(pengumuman.OR[0].tanggal.gte instanceof Date);
  assert.equal(pengumuman.OR[0].tanggal.gte.toISOString(), '2026-01-01T00:00:00.000Z');
  // Batas atas eksklusif ke hari berikutnya.
  assert.equal(pengumuman.OR[0].tanggal.lt.toISOString(), '2026-02-01T00:00:00.000Z');

  const bkk = buildWhere(CATEGORY_DEFINITIONS.bkk, { status: 'all', dateFrom: '2026-01-01', dateTo: null });
  assert.ok(bkk.OR[0].deadline.gte);

  const events = buildWhere(CATEGORY_DEFINITIONS.events, { status: 'all', dateFrom: '2026-01-01', dateTo: '2026-01-31' });
  assert.ok(Array.isArray(events.AND));
  // Irisan rentang: mulai < batas atas, selesai/mulai >= batas bawah.
  assert.ok(events.AND[0].tanggalMulai.lt);
  assert.ok(events.AND[1].OR[0].tanggalSelesai.gte);

  // Berita memakai createdAt langsung.
  const berita = buildWhere(CATEGORY_DEFINITIONS.berita, { status: 'all', dateFrom: '2026-01-01', dateTo: null });
  assert.ok(berita.createdAt.gte);
});

test('buildWhere tidak memaksakan status pada BKK tetapi menerapkannya pada berita', () => {
  const bkk = buildWhere(CATEGORY_DEFINITIONS.bkk, { status: 'draft', dateFrom: null, dateTo: null });
  assert.equal(bkk.status, undefined, 'BKK memakai enum aktif/ditutup');
  const berita = buildWhere(CATEGORY_DEFINITIONS.berita, { status: 'draft', dateFrom: null, dateTo: null });
  assert.equal(berita.status, 'draft');
});

// ── Nama file ──

test('jakartaCompactTimestamp memakai zona Asia/Jakarta', () => {
  // 2026-12-02T03:04:05Z = 10:04:05 WIB.
  assert.equal(jakartaCompactTimestamp(new Date('2026-12-02T03:04:05.000Z')), '20261202-100405');
  // 2026-12-01T20:00:00Z = 2026-12-02 03:00 WIB (lintas hari).
  assert.equal(jakartaCompactTimestamp(new Date('2026-12-01T20:00:00.000Z')), '20261202-030000');
});

// Pastikan modul zlib tidak diimpor tanpa dipakai (regresi lint sederhana).
test('zlib tersedia untuk inflate uji', () => {
  assert.equal(typeof zlib.inflateRawSync, 'function');
  assert.equal(inflateRawSync(zlib.deflateRawSync(Buffer.from('x'))).toString(), 'x');
});