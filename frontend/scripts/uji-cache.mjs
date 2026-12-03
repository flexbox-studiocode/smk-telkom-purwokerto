// Cache policy + stale-chunk recovery checks. Run after `vite build` to also check dist/.
// Usage: node scripts/uji-cache.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { RELOAD_PENDING_MS, isChunkLoadError, isReloadPending, reloadOnceForStaleChunk } from '../src/utils/staleChunkReload.js';

const root = path.resolve(import.meta.dirname, '..');
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const full = path.join(dir, name);
  return statSync(full).isDirectory() ? walk(full) : [full];
});

// 1) The .htaccess "immutable" FilesMatch must match every Vite-hashed file and no unhashed one.
const htaccess = readFileSync(path.join(root, '../docs-cpanel/frontend.htaccess'), 'utf8');
const blocks = [...htaccess.matchAll(/<FilesMatch "([^"]+)">\s*Header set Cache-Control "([^"]+)"/g)].map(([, re, value]) => ({ re: new RegExp(re), value }));
assert.equal(blocks.length, 3, 'expected static, hashed and HTML FilesMatch blocks');
// Apache applies every matching block in order; the last one wins.
const policy = (name) => blocks.filter((b) => b.re.test(name)).at(-1)?.value;
const IMMUTABLE = 'public, max-age=31536000, immutable';

const publicDir = path.join(root, 'public');
for (const file of walk(publicDir)) {
  const name = path.basename(file);
  assert.notEqual(policy(name), IMMUTABLE, `public/${path.relative(publicDir, file)} is unhashed but would be cached as immutable; rename it`);
}
// vercel.json marks /assets/:file (one segment) immutable, so public/assets may only hold folders.
for (const name of readdirSync(path.join(publicDir, 'assets'))) {
  assert.ok(statSync(path.join(publicDir, 'assets', name)).isDirectory(), `public/assets/${name} collides with hashed build output; move it into a subfolder`);
}
const vercel = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const immutableSources = vercel.headers.filter((h) => h.headers.some((x) => /immutable/.test(x.value))).map((h) => h.source);
assert.deepEqual(immutableSources, ['/assets/:file'], 'vercel.json: only top-level /assets/:file may be immutable');

assert.equal(policy('index.html'), 'public, max-age=0, must-revalidate');
assert.equal(policy('app.html'), 'public, max-age=0, must-revalidate');
assert.equal(policy('nexa-mark.png'), 'public, max-age=3600, stale-while-revalidate=86400');
assert.equal(policy('react-vendor-3f9a0c1d.js'), IMMUTABLE);
assert.match(htaccess, /RewriteRule \^assets\/ - \[L\]/, 'missing /assets files must 404, not fall back to app.html');

const dist = path.join(root, 'dist');
if (existsSync(path.join(dist, 'assets'))) {
  let hashed = 0;
  for (const name of readdirSync(path.join(dist, 'assets'))) {
    if (statSync(path.join(dist, 'assets', name)).isDirectory()) continue;
    assert.equal(policy(name), IMMUTABLE, `dist/assets/${name} would not get long-term caching`);
    hashed++;
  }
  for (const file of walk(dist).filter((f) => f.endsWith('.html'))) assert.equal(policy(path.basename(file)), 'public, max-age=0, must-revalidate');
  console.log(`dist: ${hashed} hashed assets immutable`);
} else console.log('dist/ not built: skipped build-output checks');

// 2) Stale chunk recovery reloads once, never loops, never reloads offline or without storage.
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
let reloads = 0;
const location = { reload: () => { reloads++; } };
const storage = memory();
assert.equal(isReloadPending(1_000_000), false);
assert.equal(reloadOnceForStaleChunk({ storage, location, now: 1_000_000, online: true }), true);
assert.equal(isReloadPending(1_000_000 + 1000), true);
// A reload the user cancelled (beforeunload "stay") must not leave a permanent loading screen.
assert.equal(isReloadPending(1_000_000 + RELOAD_PENDING_MS), false);
assert.equal(reloadOnceForStaleChunk({ storage, location, now: 1_000_000 + 60_000, online: true }), false, 'second failure right after reload must not reload again');
assert.equal(reloadOnceForStaleChunk({ storage, location, now: 1_000_000 + 6 * 60_000, online: true }), true, 'a later deploy may reload again');
assert.equal(reloadOnceForStaleChunk({ storage: memory(), location, now: 1, online: false }), false);
assert.equal(reloadOnceForStaleChunk({ storage: { getItem() { throw new Error('denied'); } }, location, now: 1, online: true }), false);
assert.equal(reloads, 2);

for (const message of [
  'Failed to fetch dynamically imported module: https://smktelkom-pwt.sch.id/assets/BeritaPage-abc12345.js', // Chromium
  'error loading dynamically imported module: https://x/assets/a-12345678.js', // Firefox
  'Importing a module script failed.', // Safari
  'Unable to preload CSS for /assets/LandingPage-D0OUkj7c.css', // Vite CSS preload
]) assert.ok(isChunkLoadError(new TypeError(message)), message);
assert.equal(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'map')")), false);

console.log('cache policy and stale-chunk checks passed');
