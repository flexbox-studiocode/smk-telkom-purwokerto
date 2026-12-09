// Run: npm run nexa:prechat. Form rules on the client must agree with the server's.
import assert from 'node:assert/strict';
import { validasiPrechat, telepon, pesanGalatPrechat, buatKunciIdempotensi, PESAN_UMUM_DEFAULT } from '../src/utils/nexaPrechat.js';
import { prechatSchema } from '../../backend/src/modules/stela/prechat.mjs';

const dasar = { nama: 'Budi Santoso', telepon: '081234567890', usia: '16', kategori: 'sekolah' };
const kasus = [
  [{}, true],
  [{ nama: '' }, false], [{ nama: '   ' }, false], [{ nama: 'A' }, false], [{ nama: '12345' }, false], [{ nama: "Dewi O'Neil-Putri" }, true], [{ nama: 'Siti Nur’aini' }, true],
  [{ telepon: '' }, false], [{ telepon: '123' }, false], [{ telepon: 'abc' }, false], [{ telepon: '+6281234567890' }, true], [{ telepon: '6281234567890' }, true],
  [{ telepon: '0812-3456-7890' }, true], [{ telepon: '(0812) 3456 7890' }, true], [{ telepon: '+1 202 555 0100' }, false], [{ telepon: '08123456789012345' }, false],
  [{ usia: '' }, false], [{ usia: '4' }, false], [{ usia: '5' }, true], [{ usia: '100' }, true], [{ usia: '101' }, false], [{ usia: '16.5' }, false], [{ usia: '-3' }, false], [{ usia: '1e1' }, false],
  [{ kategori: '' }, false], [{ kategori: 'umum' }, false], [{ kategori: 'instansi' }, true],
];
for (const [override, valid] of kasus) {
  const input = { ...dasar, ...override };
  const klien = Object.keys(validasiPrechat(input)).length === 0;
  // persetujuan disuplai true agar kasus bersama hanya menguji bidang identitas.
  const server = prechatSchema.safeParse({ nama: input.nama, telepon: input.telepon, usia: /^\d+$/.test(input.usia) ? Number(input.usia) : Number.NaN, kategori: input.kategori, persetujuan: true }).success;
  assert.equal(klien, valid, `klien: ${JSON.stringify(override)}`);
  assert.equal(server, valid, `server: ${JSON.stringify(override)}`);
}
// Persetujuan kebijakan privasi ditegakkan server: wajib boolean true.
const dasarServer = { nama: 'Budi Santoso', telepon: '081234567890', usia: 16, kategori: 'sekolah' };
assert.equal(prechatSchema.safeParse({ ...dasarServer, persetujuan: true }).success, true);
assert.equal(prechatSchema.safeParse({ ...dasarServer, persetujuan: false }).success, false);
assert.equal(prechatSchema.safeParse(dasarServer).success, false);
// Category is only demanded once the age is valid (it is hidden before that).
assert.deepEqual(Object.keys(validasiPrechat({ ...dasar, usia: '3', kategori: '' })), ['usia']);
assert.deepEqual(Object.keys(validasiPrechat({ ...dasar, kategori: '' })), ['kategori']);
// The phone stays a string: the leading zero is never lost.
assert.equal(telepon('0812-3456 7890'), '081234567890');

// Every failure mode maps to a specific, non-empty message and never to a raw
// server string. Must stay in sync with apiClient ApiError (status + code).
const petaGalat = [
  [{ code: 'network_error', status: 0 }, /terhubung ke server/i],
  [{ status: 429 }, /terlalu banyak/i],
  [{ code: 'idempotency_conflict', status: 409 }, /sudah terpakai/i],
  [{ status: 409 }, /sudah terpakai/i],
  [{ status: 401 }, /sesi tidak valid/i],
  [{ status: 403 }, /sesi tidak valid/i],
  [{ status: 422 }, /periksa kembali/i],
  [{ code: 'validation_error', status: 400 }, /periksa kembali/i],
  [{ status: 400 }, /periksa kembali/i],
  [{ status: 500 }, /server sedang bermasalah/i],
  [{ status: 502 }, /server sedang bermasalah/i],
  [{ status: 503 }, /server sedang bermasalah/i],
  [{ status: 418 }, PESAN_UMUM_DEFAULT],
  [undefined, PESAN_UMUM_DEFAULT],
  [null, PESAN_UMUM_DEFAULT],
];
for (const [error, pola] of petaGalat) {
  const pesan = pesanGalatPrechat(error);
  assert.ok(typeof pesan === 'string' && pesan.trim().length > 0, `pesan kosong untuk ${JSON.stringify(error)}`);
  if (pola instanceof RegExp) assert.match(pesan, pola, `peta galat untuk ${JSON.stringify(error)}`);
  else assert.equal(pesan, pola, `peta galat untuk ${JSON.stringify(error)}`);
}
console.log('NEXA pre-chat: client and server validation agree on', kasus.length, 'cases.');
console.log('NEXA pre-chat: failure-mode mapping covers', petaGalat.length, 'cases.');

// Kunci idempoten harus ACAK per percobaan. Kunci deterministik (dulu diturunkan
// dari useId) membuat semua pengunjung sama sehingga hanya pendaftar pertama
// berhasil; ini mencegah regresi itu.
const kunci = Array.from({ length: 20 }, () => buatKunciIdempotensi());
assert.equal(new Set(kunci).size, kunci.length, 'kunci idempoten tidak boleh berulang antar panggilan');
for (const k of kunci) assert.match(k, /^prechat-[A-Za-z0-9_-]{8,}$/, `format kunci: ${k}`);
assert.notEqual(buatKunciIdempotensi(), buatKunciIdempotensi(), 'dua panggilan menghasilkan kunci berbeda');
console.log('NEXA pre-chat: idempotency keys are unique per attempt (20 samples).');
