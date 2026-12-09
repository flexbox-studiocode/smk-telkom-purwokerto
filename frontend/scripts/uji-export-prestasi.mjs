import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/admin/export-konten/ExportKontenPage.jsx', import.meta.url), 'utf8');
const data = readFileSync(new URL('../src/data/dummyData.js', import.meta.url), 'utf8');

const expectedOrder = ['prestasi', 'bkk', 'berita', 'pengumuman', 'events', 'hall_of_fame', 'project_showcase'];
const orderMatch = source.match(/const CATEGORY_ORDER = \[([^\]]+)\]/);
assert.ok(orderMatch, 'CATEGORY_ORDER harus ada');
const order = [...orderMatch[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
assert.deepEqual(order, expectedOrder, 'Prestasi harus kategori pertama, urutan kategori harus tepat');
assert.match(source, /prestasi:\s*\{\s*label: 'Prestasi', icon: Trophy, desc: 'Pencapaian dan prestasi siswa SMK Telkom Purwokerto\.'/);
assert.match(source, /setSelected\(new Set\(CATEGORY_ORDER\)\)/, 'Pilih Semua harus mencakup Prestasi');
assert.match(source, /setSelected\(new Set\(\)\)/, 'Hapus Pilihan harus mengosongkan semua kategori');

const menuMatch = data.match(/label: 'Konten Sekolah',[\s\S]*?children: \[([\s\S]*?)\n {4}\],/);
assert.ok(menuMatch, 'grup Konten Sekolah harus tersedia');
const menuRoutes = [...menuMatch[1].matchAll(/to: '(\/dashboard\/[^']+)'/g)].map((match) => match[1]);
assert.deepEqual(menuRoutes, [
  '/dashboard/prestasi',
  '/dashboard/berita',
  '/dashboard/pengumuman',
  '/dashboard/bkk',
  '/dashboard/kalender',
  '/dashboard/hall-of-fame',
  '/dashboard/project-showcase',
  '/dashboard/export-konten',
]);

console.log('Export Prestasi UI: urutan kategori, card, Pilih Semua/Hapus Pilihan, dan route menu lulus.');