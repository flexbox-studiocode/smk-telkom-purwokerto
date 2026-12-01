import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLoginMetadata } from '../src/utils/loginMetadata.js';

// Deteksi perangkat hanya memakai parser User-Agent teruji (ua-parser-js).
// Hasilnya metadata observasional, bukan identitas atau faktor autentikasi.
const UA = {
  chromeWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  android: 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.2210.91',
  firefoxLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:122.0) Gecko/20100101 Firefox/122.0',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
};

test('Chrome di Windows terdeteksi sebagai desktop', () => {
  const meta = parseLoginMetadata(UA.chromeWindows);
  assert.equal(meta.deviceType, 'desktop');
  assert.equal(meta.operatingSystem, 'Windows');
  assert.equal(meta.browser, 'Chrome');
  assert.equal(meta.browserVersion, '120');
  assert.equal(meta.deviceName, 'Windows Desktop');
});

test('Android terdeteksi sebagai mobile dengan model perangkat', () => {
  const meta = parseLoginMetadata(UA.android);
  assert.equal(meta.deviceType, 'mobile');
  assert.equal(meta.operatingSystem, 'Android');
  assert.equal(meta.browser, 'Chrome');
  assert.match(meta.deviceName, /SM-A155F|Android Mobile/);
});

test('iOS iPhone terdeteksi sebagai mobile dan iPad sebagai tablet', () => {
  const iphone = parseLoginMetadata(UA.iphone);
  assert.equal(iphone.operatingSystem, 'iOS');
  assert.equal(iphone.deviceType, 'mobile');
  assert.equal(iphone.browser, 'Safari');
  assert.equal(iphone.deviceName, 'iPhone');

  const ipad = parseLoginMetadata(UA.ipad);
  assert.equal(ipad.operatingSystem, 'iOS');
  assert.equal(ipad.deviceType, 'tablet');
  assert.equal(ipad.deviceName, 'iPad');
  // Model yang dilaporkan parser dipakai apa adanya; tidak ada model karangan.
  assert.ok(!/Tablet/.test(ipad.deviceName) || ipad.deviceName === 'iPad');
});

test('Edge, Firefox, dan Safari dikenali beserta OS-nya', () => {
  assert.equal(parseLoginMetadata(UA.edge).browser, 'Edge');
  const firefox = parseLoginMetadata(UA.firefoxLinux);
  assert.equal(firefox.browser, 'Firefox');
  assert.equal(firefox.operatingSystem, 'Linux');
  assert.equal(firefox.deviceType, 'desktop');
  assert.equal(parseLoginMetadata(UA.mac).operatingSystem, 'macOS');
});

test('User-Agent absurd atau kosong tetap aman', () => {
  for (const value of [undefined, null, '', '   ', '\u0000\u0001----', 'A'.repeat(5000), { toString: () => 'x' }]) {
    const meta = parseLoginMetadata(value);
    assert.ok(['desktop', 'mobile', 'tablet', 'unknown'].includes(meta.deviceType));
    assert.ok(meta.browser.length > 0);
    assert.ok(meta.operatingSystem.length > 0);
    assert.ok(meta.userAgent === null || meta.userAgent.length <= 512);
    assert.ok(!/[<>]/.test(meta.deviceName), 'nama perangkat tidak boleh memuat markup');
  }
});
