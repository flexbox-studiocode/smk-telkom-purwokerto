import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { base64ToBytes, buildJpegPdf } from '../src/utils/pdfCards.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

// --- Detail Hall of Fame: Rich Text dirender lewat RichContent ---
const detail = await read('../src/pages/HallOfFameDetailPage.jsx');
assert.match(detail, /import RichContent from '\.\.\/components\/RichContent'/, 'detail harus memakai RichContent');
assert.match(detail, /<RichContent value=\{person\.deskripsi\}/, 'deskripsi harus dirender sebagai rich text');
assert.match(detail, /richTextToPlain\(data\.deskripsi\)/, 'meta description harus berupa teks polos');
assert.doesNotMatch(detail, /whitespace-pre-line[^>]*>\{person\.deskripsi\}/, 'deskripsi tidak boleh lagi jadi <p> mentah');
assert.match(detail, /Profil Hall of Fame lainnya/, 'harus ada section profil lainnya');

// --- Kartu export: satu komponen untuk preview, PNG, PDF, dan print ---
const card = await read('../src/components/hall-of-fame/HallOfFameExportCard.jsx');
assert.match(card, /className="hof-card"/);
assert.match(card, /hof-card__name/);
assert.match(card, /hof-card__photo/);
assert.match(card, /ContentImage/, 'foto/logo memakai ContentImage dengan fallback');
assert.match(card, /logo-smk-telkom-purwokerto\.png/, 'kartu menyertakan logo sekolah');

const cardCss = await read('../src/components/hall-of-fame/hall-of-fame-card.css');
assert.match(cardCss, /\.hof-card\s*\{[^}]*width:\s*720px/s);
assert.match(cardCss, /\.hof-card\s*\{[^}]*min-height:\s*900px/s);
assert.match(cardCss, /@media print/);
assert.match(cardCss, /@page\s*\{\s*size:\s*152\.4mm 190\.5mm/);
assert.match(cardCss, /#hall-of-fame-print-root/);
assert.match(cardCss, /print-color-adjust:\s*exact/);

// --- Foto profil tidak terpotong: dekorasi dipisah dari wrapper foto ---
assert.match(card, /hof-card__decor/, 'header punya layer dekorasi terpisah');
assert.match(cardCss, /\.hof-card__decor\s*\{[^}]*overflow:\s*hidden/s, 'dekorasi yang dikurung, bukan header');
const headerRule = cardCss.match(/\.hof-card__header\s*\{[^}]*\}/s)?.[0] || '';
assert.doesNotMatch(headerRule, /overflow:\s*hidden/, 'header tidak boleh overflow:hidden (memotong foto)');
assert.match(cardCss, /\.hof-card__photo-wrap\s*\{[^}]*bottom:\s*-118px/s, 'foto overlap batas header/body');
assert.match(cardCss, /\.hof-card__photo\s*\{[^}]*object-position:\s*50%\s+25%/s, 'framing foto aman, bukan top');
assert.match(cardCss, /\.hof-card__body\s*\{[^}]*padding:\s*156px/s, 'body memberi ruang untuk foto');
assert.match(card, /photoPosition = '50% 25%'/, 'object-position bisa dikustom per export');
assert.match(card, /style=\{\{ objectPosition: photoPosition \}\}/);

// --- Gradasi identitas sekolah ---
assert.match(cardCss, /--hof-deep:\s*#9f001a/);
assert.match(cardCss, /--hof-red:\s*#c8102e/);
assert.match(cardCss, /--hof-soft:\s*#e31b36/);
assert.match(cardCss, /\.hof-card__header\s*\{[^}]*linear-gradient\(135deg/s, 'header memakai gradient');
assert.match(cardCss, /\.hof-card__footer\s*\{[^}]*linear-gradient/s, 'footer memakai gradient');

// --- Service export: PNG 3x, PDF tanpa A4 kosong, print hanya kartu ---
const service = await read('../src/utils/hallOfFameCardExport.js');
assert.match(service, /pixelRatio:\s*3/, 'PNG minimal 3x ukuran visual');
assert.match(service, /export async function hallOfFameCardPng/);
assert.match(service, /export async function hallOfFameCardPdf/);
assert.match(service, /export async function printHallOfFameCard/);
assert.match(service, /cacheBust:\s*true/, 'gambar/font harus dimuat ulang sebelum export');
assert.match(service, /crossOrigin = 'anonymous'/, 'gambar lintas origin diperiksa sebelum export');

// --- Admin page: tombol PNG/PDF/Cetak dan state export ---
const admin = await read('../src/pages/admin/hall-of-fame/HallOfFamePage.jsx');
assert.match(admin, /'Download PNG'/);
assert.match(admin, /'Download PDF'/);
assert.match(admin, /'Cetak'/);
assert.match(admin, /HallOfFameCardPreview/, 'preview memakai kartu export yang sama');
assert.match(admin, /disabled=\{Boolean\(exporting\)\}/, 'tombol dinonaktifkan selama proses');
assert.match(admin, /role="alert"/, 'error export diberitahukan ke admin');

// --- Builder PDF: valid, berisi JPEG, halaman sesuai rasio kartu ---
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
const pdf = buildJpegPdf(jpeg, 2160, 2880);
assert.equal(pdf.type, 'application/pdf');
const bytes = new Uint8Array(await pdf.arrayBuffer());
const text = Buffer.from(bytes).toString('latin1');
assert.ok(text.startsWith('%PDF-1.4'), 'header PDF');
assert.ok(text.includes('/Filter /DCTDecode'), 'gambar disimpan sebagai JPEG');
assert.ok(text.includes('/Width 2160 /Height 2880'), 'dimensi gambar sesuai export 3x');
assert.ok(text.includes('/MediaBox [0 0 576 720]'), 'halaman mengikuti rasio kartu 4:5');
assert.ok(text.includes('/Subtype /Image'));
assert.ok(text.trimEnd().endsWith('%%EOF'), 'akhir berkas PDF');
assert.equal((text.match(/\/Type \/Page\b/g) || []).length, 1, 'PDF hanya satu halaman');

// --- base64ToBytes ---
const decoded = base64ToBytes('data:image/jpeg;base64,/9j/2Q==');
assert.deepEqual([...decoded].slice(0, 3), [0xff, 0xd8, 0xff]);

console.log('Hall of Fame export: rich text detail, kartu tunggal, tombol PNG/PDF/Cetak, dan PDF 1 halaman lulus.');