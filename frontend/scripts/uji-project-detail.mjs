import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/pages/ProjectDetailPage.jsx', import.meta.url), 'utf8');

// Rich text tetap memakai sanitizer yang sama.
assert.match(source, /import RichContent from '\.\.\/components\/RichContent'/);
assert.match(source, /<RichContent value=\{item\.deskripsi\}/);

// Gambar utama dan fallback branded.
assert.match(source, /const mainImage = item\?\.gambarUtamaUrl \|\| item\?\.thumbnailUrl/);
assert.match(source, /variant="umum"[\s\S]*?src=\{mainImage\}/);

// Tautan eksternal aman.
assert.match(source, /safeExternalHref\(item\?\.demoUrl\)/);
assert.match(source, /safeExternalHref\(item\?\.repositoryUrl\)/);
assert.match(source, /rel="noopener noreferrer"/);

// Section wajib.
assert.match(source, /Tentang Proyek/);
assert.match(source, /Tim Pengembang \/ Anggota Proyek/);
assert.match(source, /Teknologi yang Digunakan/);
assert.match(source, /Galeri Proyek/);

// Bug separator mojibake sudah diperbaiki.
assert.doesNotMatch(source, /join\(' \? '\)/, 'separator anggota tidak boleh " ? "');
assert.match(source, /\.join\(' · '\)/);

// Teknologi dideduplikasi dan badge kosong tidak dirender.
assert.match(source, /new Set\(/);
assert.match(source, /loading="lazy"/, 'galeri memakai lazy loading');
assert.match(source, /Kembali ke Jurusan/);
// Tombol kembali ke Jurusan: link React Router bertema merah, bukan teks polos.
assert.match(source, /to="\/jurusan"/, 'memakai Link internal ke /jurusan');
assert.doesNotMatch(source, /window\.location\s*=\s*['"]\/jurusan/, 'tidak memakai window.location untuk navigasi internal');
assert.match(source, /bg-\[#cd091d\]/, 'tombol memakai merah utama');
assert.match(source, /items-center[^"]*rounded-full/, 'tombol rounded-full');
assert.match(source, /min-h-11/, 'tinggi tombol minimal 44px');
assert.match(source, /hover:bg-\[#a8071a\]/, 'hover memakai merah lebih gelap');
assert.match(source, /focus-visible:outline/, 'focus-visible jelas');
assert.match(source, /active:bg-\[#8f0616\]/, 'active state tersedia');

// Kondisi data kosong tetap aman: section hanya muncul bila ada isi.
assert.match(source, /members\.length > 0 &&/);
assert.match(source, /technologies\.length > 0 &&/);
assert.match(source, /images\.length > 0 &&/);

console.log('Project detail: rich text, gambar utama/fallback, tim, teknologi dedupe, galeri lazy, dan navigasi lulus.');