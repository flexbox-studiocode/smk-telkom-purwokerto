// Unit test pembentukan URL media: origin publik tidak boleh loopback, host
// header tidak dipercaya tanpa allowlist, dan path berkas tidak berubah.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

const uploadRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'smk-media-url-'));
process.env.NODE_ENV = 'production';
process.env.DATABASE_URL ||= 'mysql://test:test@127.0.0.1:3306/test';
process.env.SESSION_SECRET ||= 'test-session-secret-do-not-use-in-production-123456';
process.env.FRONTEND_URL = 'https://smk.example.test';
process.env.PUBLIC_URL = 'https://api.smk.example.test';
process.env.MEDIA_BASE_URL = 'https://media.smk.example.test';
process.env.PUBLIC_STORAGE_URL = '';
process.env.UPLOAD_ROOT = uploadRoot;

const { storage, isUsableMediaBaseUrl, mediaBaseUrlFromRequest } = await import('../src/utils/storage.js');

const req = (host, protocol = 'https') => ({ protocol, get: (name) => (name === 'host' ? host : undefined) });

test('URL media production menolak loopback dan menerima origin publik', () => {
  assert.equal(isUsableMediaBaseUrl('http://localhost:3000'), false);
  assert.equal(isUsableMediaBaseUrl('http://127.0.0.1:3000'), false);
  assert.equal(isUsableMediaBaseUrl('https://media.smk.example.test'), true);
  assert.equal(isUsableMediaBaseUrl('javascript:alert(1)'), false);
});

test('origin request hanya dipakai bila host ada di allowlist', () => {
  assert.equal(mediaBaseUrlFromRequest(req('media.smk.example.test')), 'https://media.smk.example.test');
  assert.equal(mediaBaseUrlFromRequest(req('api.smk.example.test')), 'https://api.smk.example.test');
  assert.equal(mediaBaseUrlFromRequest(req('localhost:3000')), null);
  assert.equal(mediaBaseUrlFromRequest(req('evil.example.test')), null);
});

test('storage.put memakai MEDIA_BASE_URL walau ada baseUrl loopback', async () => {
  const url = await storage.put('content-images', 'sub/foto uji.webp', Buffer.from('test'), 'http://localhost:3000');
  assert.equal(url, 'https://media.smk.example.test/uploads/content-images/sub/foto%20uji.webp');
  assert.equal(await storage.exists('content-images', 'sub/foto uji.webp'), true);
  await storage.delete('content-images', 'sub/foto uji.webp');
  await fs.rm(uploadRoot, { recursive: true, force: true });
});