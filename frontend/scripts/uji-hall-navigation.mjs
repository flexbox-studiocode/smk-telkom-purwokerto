import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

// --- Helper navigasi diuji sebagai unit di Node (tanpa browser) ---
const navSource = await read('../src/components/hall-of-fame/hallOfFameNavigation.js');
const executable = navSource
  .replace(/export const /g, 'const ')
  .replace(/export function /g, 'function ')
  .replace(/export \{[^}]+\};?/g, '');
const {
  sanitizeOrigin, hallOfFameLinkState, resolveHallOfFameOrigin, HALL_OF_FAME_ORIGINS,
} = runInNewContext(`${executable}\n({ sanitizeOrigin, hallOfFameLinkState, resolveHallOfFameOrigin, HALL_OF_FAME_ORIGINS });`);

// Hanya rute internal yang diizinkan yang lolos.
assert.equal(sanitizeOrigin('/'), '/', 'Beranda valid');
assert.equal(sanitizeOrigin('/prestasi'), '/prestasi', 'Prestasi valid');
assert.equal(sanitizeOrigin('/prestasi/'), '/prestasi', 'Trailing slash dinormalisasi');
assert.equal(sanitizeOrigin('/prestasi?tab=1'), '/prestasi', 'Query dibuang');
assert.equal(sanitizeOrigin('/prestasi#hall-of-fame'), '/prestasi', 'Fragment dibuang');
assert.equal(sanitizeOrigin('https://evil.example/'), null, 'URL absolut ditolak');
assert.equal(sanitizeOrigin('//evil.example'), null, 'Protocol-relative ditolak');
assert.equal(sanitizeOrigin('javascript:alert(1)'), null, 'Skema javascript ditolak');
assert.equal(sanitizeOrigin('/admin/hall-of-fame'), null, 'Path sembarang ditolak');
assert.equal(sanitizeOrigin('\\evil'), null, 'Backslash-path ditolak');
assert.equal(sanitizeOrigin(null), null, 'Null ditolak');
assert.equal(sanitizeOrigin(123), null, 'Non-string ditolak');
assert.equal(sanitizeOrigin(undefined), null, 'Undefined ditolak');

// State kartu: {@link hallOfFameLinkState} aman untuk lokasi tidak dikenal.
assert.equal(hallOfFameLinkState('/')?.from, '/');
assert.equal(hallOfFameLinkState('/prestasi')?.from, '/prestasi');
assert.equal(hallOfFameLinkState('/admin'), undefined, 'Asal terlarang tidak diteruskan');
assert.equal(hallOfFameLinkState('https://evil.example'), undefined);

// Resolusi di detail page: state valid -> rute diizinkan -> default Beranda.
assert.equal(resolveHallOfFameOrigin('/prestasi').label, 'Kembali ke Prestasi');
assert.equal(resolveHallOfFameOrigin('/prestasi').path, '/prestasi');
assert.equal(resolveHallOfFameOrigin('/').label, 'Kembali ke Beranda');
assert.equal(resolveHallOfFameOrigin(undefined).path, '/', 'Pengunjung langsung kembali ke Beranda');
assert.equal(resolveHallOfFameOrigin('https://evil.example').path, '/', 'URL eksternal jatuh ke Beranda');
assert.equal(resolveHallOfFameOrigin('/admin').path, '/', 'Path sembarang jatuh ke Beranda');
assert.equal(HALL_OF_FAME_ORIGINS['/'].breadcrumb, 'Beranda');

// --- Komponen memakai helper, bukan string hardcoded ---
const card = await read('../src/components/hall-of-fame/HallOfFameCard.jsx');
assert.match(card, /import \{ hallOfFameLinkState \} from '\.\/hallOfFameNavigation'/, 'kartu mengirim konteks asal');
assert.match(card, /state=\{hallOfFameLinkState\(origin\)\}/, 'state berasal dari helper yang tervalidasi');
assert.doesNotMatch(card, /<Link[\s\S]*<Link/, 'tidak boleh ada Link bersarang');
assert.match(card, /variant === 'preview'[\s\S]*?<article/, 'preview admin tidak navigasi publik');

// Beranda dan Prestasi mengirim konteks berbeda.
const landing = await read('../src/components/hall-of-fame/HallOfFameSection.jsx');
assert.match(landing, /HallOfFameCard[^>]*origin="\/"/, 'Beranda mengirim origin "/"');
const prestasi = await read('../src/components/prestasi/PrestasiPerjalananSection.jsx');
assert.match(prestasi, /HallOfFameCard[^>]*origin="\/prestasi"/, 'Prestasi mengirim origin "/prestasi"');

// Detail page membaca state tervalidasi dan merender label dinamis.
const detail = await read('../src/pages/HallOfFameDetailPage.jsx');
assert.match(detail, /import \{ Link, useLocation, useParams \} from 'react-router-dom'/);
assert.match(detail, /const location = useLocation\(\)/);
assert.match(detail, /resolveHallOfFameOrigin\(location\.state\?\.from\)/);
assert.match(detail, /to=\{origin\.path\}/, 'tombol kembali menuju rute asal tervalidasi');
assert.match(detail, /\{origin\.label\}/, 'label tombol kembali dinamis');
assert.match(detail, /Profil Hall of Fame lainnya/);
assert.match(detail, /state=\{\{ from: origin\.path \}\}/, 'profil lain mempertahankan konteks asal');

console.log('Hall of Fame navigation: origin sanitized, labels contextual, dan related tetap sekonteks.');
