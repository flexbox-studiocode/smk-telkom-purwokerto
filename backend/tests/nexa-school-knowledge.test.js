import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KONTEN_SEKOLAH } from '../src/modules/stela/konten-sekolah.mjs';

// Fakta kanonik: SMK Telkom Purwokerto berdiri 30 Januari 1993. Satu sumber
// context dipakai buildPrompt; nilai lama 2012 tidak boleh muncul lagi.

test('konteks sekolah memuat tanggal berdiri kanonik', () => {
  assert.match(KONTEN_SEKOLAH, /30 Januari 1993/);
  assert.match(KONTEN_SEKOLAH, /year: 1993[\s\S]*?Sekolah Berdiri/);
});

test('konteks sekolah tidak lagi menyebut berdiri pada 2012', () => {
  assert.doesNotMatch(KONTEN_SEKOLAH, /berdiri pada tahun 2012/i);
  assert.doesNotMatch(KONTEN_SEKOLAH, /year: 2012[\s\S]{0,80}Sekolah Berdiri/);
});
