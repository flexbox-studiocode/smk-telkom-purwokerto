import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIpAddress, parseLoginMetadata, requestIp } from '../src/utils/loginMetadata.js';

// Deteksi perangkat hanya memakai parser User-Agent teruji (ua-parser-js).
// Hasilnya metadata observasional, bukan identitas atau faktor autentikasi.
const UA = {
  chromeWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  edgeWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.2210.91',
  firefoxLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:122.0) Gecko/20100101 Firefox/122.0',
  firefoxUbuntu: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:122.0) Gecko/20100101 Firefox/122.0',
  android: 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Mobile Safari/537.36',
  samsungInternet: 'Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  node: 'node',
};

test('Chrome di Windows terdeteksi sebagai desktop', () => {
  const meta = parseLoginMetadata(UA.chromeWindows);
  assert.equal(meta.deviceType, 'desktop');
  assert.equal(meta.operatingSystem, 'Windows');
  assert.equal(meta.browser, 'Chrome');
  assert.equal(meta.browserVersion, '120');
  assert.equal(meta.deviceName, 'Windows Desktop');
  // Windows 10 dan 11 memakai "Windows NT 10.0"; versi tidak dikarang.
  assert.equal(meta.osVersion, null);
});

test('Edge di Windows terdeteksi sebagai Edge dan desktop', () => {
  const meta = parseLoginMetadata(UA.edgeWindows);
  assert.equal(meta.browser, 'Edge');
  assert.equal(meta.deviceType, 'desktop');
  assert.equal(meta.operatingSystem, 'Windows');
  assert.equal(meta.deviceName, 'Windows Desktop');
});

test('Firefox di Linux dan Ubuntu terdeteksi dengan OS yang benar', () => {
  const linux = parseLoginMetadata(UA.firefoxLinux);
  assert.equal(linux.browser, 'Firefox');
  assert.equal(linux.operatingSystem, 'Linux');
  assert.equal(linux.deviceType, 'desktop');
  assert.equal(linux.deviceName, 'Linux Desktop');

  const ubuntu = parseLoginMetadata(UA.firefoxUbuntu);
  assert.equal(ubuntu.operatingSystem, 'Ubuntu');
  assert.equal(ubuntu.deviceName, 'Ubuntu Desktop');
});

test('Chrome Android dan nama vendor Samsung terdeteksi', () => {
  const android = parseLoginMetadata(UA.android);
  assert.equal(android.deviceType, 'mobile');
  assert.equal(android.operatingSystem, 'Android');
  assert.equal(android.browser, 'Chrome');
  assert.equal(android.deviceName, 'Samsung Mobile');
  assert.equal(android.osVersion, '14');
});

test('Samsung Internet di Android dikenali', () => {
  const meta = parseLoginMetadata(UA.samsungInternet);
  assert.equal(meta.deviceType, 'mobile');
  assert.equal(meta.operatingSystem, 'Android');
  assert.equal(meta.browser, 'Samsung Internet');
  assert.equal(meta.deviceName, 'Samsung Mobile');
});

test('Safari iPhone terdeteksi mobile dan Safari', () => {
  const meta = parseLoginMetadata(UA.iphone);
  assert.equal(meta.operatingSystem, 'iOS');
  assert.equal(meta.deviceType, 'mobile');
  assert.equal(meta.browser, 'Safari');
  assert.equal(meta.deviceName, 'iPhone');
});

test('Safari iPad terdeteksi tablet dengan iPadOS', () => {
  const meta = parseLoginMetadata(UA.ipad);
  assert.equal(meta.deviceType, 'tablet');
  assert.equal(meta.browser, 'Safari');
  assert.equal(meta.deviceName, 'iPad');
  assert.equal(meta.operatingSystem, 'iPadOS');
});

test('Chrome/Safari di macOS terdeteksi desktop Mac', () => {
  const safari = parseLoginMetadata(UA.mac);
  assert.equal(safari.operatingSystem, 'macOS');
  assert.equal(safari.deviceType, 'desktop');
  assert.equal(safari.deviceName, 'Mac Desktop');

  const chrome = parseLoginMetadata(UA.macChrome);
  assert.equal(chrome.operatingSystem, 'macOS');
  assert.equal(chrome.browser, 'Chrome');
  assert.equal(chrome.deviceName, 'Mac Desktop');
});

test('User-Agent Node.js test runner tidak dianggap perangkat', () => {
  const meta = parseLoginMetadata(UA.node);
  assert.equal(meta.deviceType, 'unknown');
  assert.equal(meta.deviceName, 'Perangkat tidak dikenal');
  assert.equal(meta.browser, 'Browser tidak dikenal');
  assert.equal(meta.operatingSystem, 'Tidak diketahui');
});

test('User-Agent tidak dikenal tetap aman dan tidak menebak desktop', () => {
  const cases = [
    undefined, null, '', '   ', '\u0000\u0001----', 'A'.repeat(5000),
    { toString: () => 'x' }, 'Totally-Not-A-Browser/1.0 (weird)',
  ];
  for (const value of cases) {
    const meta = parseLoginMetadata(value);
    assert.ok(['desktop', 'mobile', 'tablet', 'unknown'].includes(meta.deviceType));
    assert.ok(meta.browser.length > 0);
    assert.ok(meta.operatingSystem.length > 0);
    assert.ok(meta.userAgent === null || meta.userAgent.length <= 512);
    assert.ok(!/[<>]/.test(meta.deviceName), 'nama perangkat tidak boleh memuat markup');
    if (!value || typeof value !== 'string' || !value.trim() || value.length > 512) {
      assert.equal(meta.deviceType, 'unknown', 'input kosong/absurd tidak dianggap desktop');
      assert.equal(meta.operatingSystem, 'Tidak diketahui');
    }
  }
});

test('User-Agent dipotong ke 512 karakter', () => {
  const meta = parseLoginMetadata(`Mozilla/5.0 ${'A'.repeat(1000)}`);
  assert.equal(meta.userAgent.length, 512);
});

test('IP dinormalisasi dari IPv4-mapped IPv6 dan bentuk loopback', () => {
  assert.equal(normalizeIpAddress('::ffff:127.0.0.1'), '127.0.0.1');
  assert.equal(normalizeIpAddress('::ffff:203.0.113.9'), '203.0.113.9');
  assert.equal(normalizeIpAddress('::ffff:7f00:1'), '127.0.0.1');
  assert.equal(normalizeIpAddress('::1'), '127.0.0.1');
  assert.equal(normalizeIpAddress('127.0.0.1'), '127.0.0.1');
});

test('IP IPv4 dan IPv6 valid dipertahankan', () => {
  assert.equal(normalizeIpAddress('203.0.113.9'), '203.0.113.9');
  assert.equal(normalizeIpAddress('2001:db8::1'), '2001:db8::1');
  assert.equal(normalizeIpAddress('fe80::1%eth0'), 'fe80::1');
});

test('IP tidak valid tidak pernah dikarang', () => {
  for (const value of [undefined, null, '', '   ', 'not-an-ip', '999.999.999.999', '1.2.3.4, 5.6.7.8', 12345]) {
    assert.equal(normalizeIpAddress(value), null);
  }
});

test('requestIp memakai req.ip hasil trust proxy dan mengabaikan header mentah', () => {
  assert.equal(requestIp({ ip: '::ffff:198.51.100.7', headers: { 'x-forwarded-for': '1.2.3.4' } }), '198.51.100.7');
  assert.equal(requestIp({ ip: '::1' }), '127.0.0.1');
  // Tanpa req.ip, socket address dipakai; header mentah tetap tidak dibaca.
  assert.equal(requestIp({ socket: { remoteAddress: '::ffff:10.0.0.5' }, headers: { 'x-forwarded-for': '1.2.3.4' } }), '10.0.0.5');
  assert.equal(requestIp({ ip: '', headers: { 'x-forwarded-for': '1.2.3.4' } }), null);
});