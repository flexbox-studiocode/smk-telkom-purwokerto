/* global document, getComputedStyle, innerWidth, innerHeight, scrollTo, NodeFilter, SVGElement */
// Typography and layout regression audit for every public page template.
// Mocks the public API with short, long and unbroken texts, then checks each page at
// 320-1920px in ID and EN for: page overflow, text clipped by a container, text spilling
// out of its own box, overlapping text, text covered by images/cards/ornaments, and
// stretched images. Automated checks do not replace looking at the screenshots.
//
//   npx vite build && npx vite preview --port 4174 --strictPort
//   PLAYWRIGHT_MODULE=<playwright(-core)> QA_URL=http://127.0.0.1:4174 node scripts/uji-layout-audit.mjs
// Options: QA_OUTPUT (report + screenshots dir), QA_WIDTHS=320,1440, QA_ROUTES=/,/berita, QA_SHOTS=375,768,1440
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4174';
const output = process.env.QA_OUTPUT || join(tmpdir(), 'layout-audit');
const list = (value, fallback) => value ? value.split(',').map(item => item.trim()).filter(Boolean) : fallback;
const widths = list(process.env.QA_WIDTHS, ['320', '375', '390', '430', '768', '1024', '1280', '1440', '1920']).map(Number);
const shotWidths = list(process.env.QA_SHOTS, ['375', '768', '1440']).map(Number);
await mkdir(join(output, 'shots'), { recursive: true });

// ---------- Mock API: realistic school content with deliberately awkward lengths ----------
const day = offset => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
const title = {
  short: 'Libur Nasional',
  medium: 'Jadwal Penilaian Sumatif Akhir Semester Ganjil 2026/2027',
  long: 'Pengumuman Hasil Seleksi Administrasi dan Jadwal Tes Microteaching serta Tes Tertulis Calon Guru Produktif Pengembangan Gim dan Rekayasa Perangkat Lunak Tahun Pelajaran 2026/2027',
  unbroken: 'Pendaftaran_Ulang_Peserta_Didik_Baru_Gelombang_Kedua_2026 Telkom',
};
const summary = 'Assalamu’alaikum Wr.Wb. Yth. Bapak/Ibu Calon Guru Pengembangan Gim. Selamat, Anda dinyatakan lolos tahap administrasi. Tes Microteaching dan Tertulis dilaksanakan Rabu, 30 September 2026 pukul 08.00 WIB di Ruang A.2.7 SMK Telkom Purwokerto. Atas perhatian dan kerja samanya kami ucapkan terima kasih.';
const html = `<p>${summary}</p><h2>Persyaratan Peserta</h2><ul><li>Membawa kartu identitas asli</li><li>Hadir 30 menit sebelum tes dimulai</li></ul><table><tr><th>No</th><th>Nama Lengkap</th><th>Jenjang Pendidikan Terakhir</th></tr><tr><td>1</td><td>Muhammad Iqbal Sukma Aji</td><td>Magister Teknologi Informasi</td></tr></table><p>Informasi lengkap: https://www.smktelkom-pwt.sch.id/pengumuman/hasil-seleksi-administrasi-calon-guru-2026</p>`;
const kinds = Object.keys(title);
const rows = (prefix, extra) => kinds.flatMap((kind, index) => [0, 1].map(copy => ({
  id: `${prefix}-${kind}-${copy}`, slug: `${prefix}-${kind}-${copy}`, judul: title[kind], status: 'published',
  created_at: `${day(-index * 3 - copy)}T02:00:00Z`, updated_at: `${day(-index)}T02:00:00Z`, ...extra(kind, index, copy),
})));
const api = {
  pengumuman: rows('pengumuman', (kind, index, copy) => ({ ringkasan: kind === 'short' ? 'Sekolah libur.' : summary, konten: html, tanggal: `${day(index + copy ? -index - copy : 0)}T01:00:00Z`, kategori: kind === 'long' ? 'Penerimaan Guru dan Tenaga Kependidikan' : 'Pengumuman' })),
  berita: rows('berita', (kind) => ({ ringkasan: kind === 'short' ? 'Kegiatan sekolah.' : summary, konten: html, penulis: kind === 'long' ? 'Tim Humas dan Publikasi SMK Telkom Purwokerto' : 'Humas' })),
  prestasi: rows('prestasi', (kind, index) => ({ deskripsi: html, tingkat: ['Nasional', 'Internasional', 'Provinsi', 'Kabupaten/Kota'][index], kategori: kind === 'long' ? 'Lomba Kompetensi Siswa Bidang Teknologi Informasi' : 'Akademik', tanggal: day(-index * 20) })),
  bkk: rows('bkk', (kind, index) => ({ status: 'aktif', posisi: kind === 'long' ? 'Junior Full Stack Software Engineer untuk Tim Platform Digital dan Integrasi Sistem' : title[kind], perusahaan: kind === 'long' ? 'PT Telekomunikasi Indonesia International (Telin) Regional Jawa Tengah' : 'PT Telkom Indonesia', lokasi: kind === 'long' ? 'Kabupaten Banyumas, Jawa Tengah' : 'Purwokerto', tipe_pekerjaan: ['Full Time', 'Magang', 'Kontrak', 'Part Time'][index], deadline: day(10 + index), deskripsi: summary, link_pendaftaran: 'https://example.com/lowongan' })),
};
const categories = ['upacara-nasional', 'penilaian-siswa', 'libur-tahun-pelajaran', 'awal-pkl', 'hari-pertama-sekolah', 'hut-smk', 'libur-akhir-semester', 'perkiraan-kelulusan'];
const events = kinds.flatMap((kind, index) => [0, 1].map(copy => ({ id: `event-${kind}-${copy}`, judul: title[kind], ringkasan: summary, deskripsi: summary, kategori: categories[index * 2 + copy], tanggal_mulai: day(index * 2 + copy - 2), tanggal_selesai: day(index * 2 + copy + (kind === 'long' ? 3 : 0)), waktu_mulai: '07:30:00', waktu_selesai: '15:00:00', lokasi: kind === 'long' ? 'Aula Utama Gedung A Lantai 3 SMK Telkom Purwokerto' : 'Aula', penyelenggara: 'Kesiswaan', status: 'published' })));
const spmb = [
  ...['Gelombang 1', 'Gelombang 2 (Jalur Prestasi Akademik dan Non-Akademik)'].map((judul, index) => ({ id: `spmb-jadwal-${index}`, jenis: 'jadwal', judul, deskripsi: summary, urutan: index + 1, tanggal_mulai: day(-10 + index * 30), tanggal_selesai: day(20 + index * 30), tanggal_seleksi: day(25 + index * 30), tanggal_pengumuman: day(28 + index * 30), status: 'published', sumber_url: 'https://spmb.example.com' })),
  ...['Pendaftaran Akun', 'Verifikasi Berkas dan Wawancara Orang Tua/Wali Calon Peserta Didik', 'Tes Potensi', 'Pengumuman'].map((judul, index) => ({ id: `spmb-timeline-${index}`, jenis: 'timeline', judul, deskripsi: summary, urutan: index + 1, tanggal_mulai: day(index * 7), status: 'published', sumber_url: 'https://spmb.example.com' })),
  ...['Jalur Reguler', 'Jalur Prestasi Akademik, Non-Akademik, dan Hafalan Al-Qur’an', 'Jalur Afirmasi'].map((judul, index) => ({ id: `spmb-skema-${index}`, jenis: 'skema', judul, deskripsi: summary, urutan: index + 1, status: 'published', sumber_url: 'https://spmb.example.com' })),
];
const json = data => JSON.stringify(data);
function respond(url) {
  const path = new URL(url).pathname.replace(/^\/api\//, '');
  const [resource, slug] = path.split('/');
  if (api[resource] && slug) {
    const row = api[resource].find(item => item.slug === decodeURIComponent(slug));
    return row ? [200, json({ data: row, canonicalSlug: row.slug })] : [404, json({ error: 'Not found' })];
  }
  if (api[resource]) return [200, json({ data: api[resource], pagination: { pages: 1 } })];
  if (path === 'events') return [200, json({ data: events, pagination: { pages: 1 } })];
  if (path === 'spmb') return [200, json({ data: spmb })];
  if (path === 'stats/spmb') return [200, json({ data: { total_pendaftar: 1284, kuota_tersedia: 432 } })];
  if (path === 'stats/visitors') return [200, json({ data: { today: 128, month: 4210, year: 51230 } })];
  if (path === 'settings') return [200, json({ data: { schoolName: 'SMK Telkom Purwokerto', academicYear: '2026/2027', spmbOpen: true, newsPageSize: 9, revision: 1, address: 'Jl. DI Panjaitan No.128, Karangreja, Purwokerto Kidul, Kec. Purwokerto Sel., Kabupaten Banyumas, Jawa Tengah 53147', phone: '(0281) 641629', email: 'info@smktelkom-pwt.sch.id' } })];
  if (path === 'config') return [200, json({ spmbInternalEnabled: false })];
  if (path === 'auth/me') return [401, json({ error: 'Unauthorized' })];
  if (path === 'auth/csrf') return [200, json({ csrfToken: 'qa' })];
  return [200, json({ data: null })];
}

// ---------- Routes: every public template once, plus dynamic details with long content ----------
const routes = list(process.env.QA_ROUTES, [
  '/', '/fasilitas', '/profil-sekolah', '/profil-sekolah/guru', '/jurusan', '/prestasi', '/bkk', '/berita', '/pengumuman', '/kalender', '/spmb',
  '/nexa', '/nexttel', '/ekstrakurikuler', '/kebijakan-privasi', '/galeri', '/sinergi', '/layanan/digits', '/bkk/panduan', '/jurusan/faq', '/jurusan/perbandingan',
  '/pengumuman/populer', '/pengumuman/semua', '/pengumuman/timeline', '/pengumuman/informasi-penting', '/berita/trending', '/berita/agenda', '/prestasi/galeri',
  '/jurusan/rpl', '/jurusan/tjat', '/profil-sekolah/guru/agustiana-dwi-nurcahyani-s-pd-m-pd', '/galeri/tim-siswa-berprestasi',
  '/berita/agenda/semianar-cyber-security-bersama-telkom', '/bkk/panduan/panduan-pengembangan-karier', '/bkk/pkl/pkl-software-engineer-huawei-indonesia',
  '/bkk/roadmap/tjat', '/jurusan/project/pengolahan-sampah-plastik-berbasis-iot',
  '/pengumuman/pengumuman-long-0', '/berita/berita-long-0', '/prestasi/prestasi-long-0', '/prestasi/prestasi-unbroken-0', '/halaman-tidak-ada',
]);

// ---------- In-page measurement ----------
function measure() {
  const out = [], seen = new Set();
  const describe = el => {
    const parts = [];
    for (let node = el; node && node !== document.body && parts.length < 3; node = node.parentElement) {
      const cls = typeof node.className === 'string' ? node.className.trim().split(/\s+/).filter(c => !/[[\]:/]/.test(c)).slice(0, 2).join('.') : '';
      parts.unshift(node.tagName.toLowerCase() + (node.id ? `#${node.id}` : '') + (cls ? `.${cls}` : ''));
    }
    return parts.join(' > ');
  };
  const add = (type, el, detail) => {
    const text = (el.innerText || el.textContent || el.getAttribute?.('alt') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const key = `${type}|${describe(el)}|${text}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ type, where: describe(el), text, detail });
  };
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) {
    const culprits = [...document.body.querySelectorAll('*')].filter(el => {
      const r = el.getBoundingClientRect();
      if (!r.width || r.right <= doc.clientWidth + 1) return false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false;
      return true;
    });
    const top = culprits.filter(el => !culprits.includes(el.parentElement)).slice(0, 3);
    if (!top.length) add('page-overflow', document.body, `${doc.scrollWidth - doc.clientWidth}px`);
    for (const el of top) add('page-overflow', el, `${doc.scrollWidth - doc.clientWidth}px, right edge ${Math.round(el.getBoundingClientRect().right)}px`);
  }

  // Elements whose text is measured: every element holding a visible, non-whitespace text node.
  const clipCache = new Map();
  const clipOf = el => {
    if (clipCache.has(el)) return clipCache.get(el);
    let rect = { left: -1e6, top: -1e6, right: 1e6, bottom: 1e6, by: null, scroller: false };
    const parent = el.parentElement;
    if (parent && parent !== document.documentElement) {
      const up = clipOf(parent);
      rect = { ...up };
      const s = getComputedStyle(parent);
      const clipsX = s.overflowX !== 'visible', clipsY = s.overflowY !== 'visible';
      if (clipsX || clipsY) {
        const r = parent.getBoundingClientRect();
        const scroller = /auto|scroll/.test(s.overflowX + s.overflowY) || parent.scrollWidth > parent.clientWidth + 16;
        if (clipsX) { rect.left = Math.max(rect.left, r.left); rect.right = Math.min(rect.right, r.right); }
        if (clipsY) { rect.top = Math.max(rect.top, r.top); rect.bottom = Math.min(rect.bottom, r.bottom); }
        rect.by = parent; rect.scroller = up.scroller || scroller;
      }
    }
    clipCache.set(el, rect);
    return rect;
  };
  const blockOf = el => { let b = el; while (b.parentElement && /^inline/.test(getComputedStyle(b).display) && getComputedStyle(b).display !== 'inline-block' && getComputedStyle(b).display !== 'inline-flex') b = b.parentElement; return b; };
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.nodeValue.trim()) continue;
    const el = node.parentElement;
    if (!el || el.closest('svg, script, style, noscript, [aria-hidden="true"], .sr-only')) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const raw = [...range.getClientRects()].filter(r => r.width > 1 && r.height > 1);
    // What is actually painted: each line cut to the element's own clip (line-clamp, truncate) and its ancestors'.
    const own = getComputedStyle(el).overflow !== 'visible' ? el.getBoundingClientRect() : null;
    const clip = clipOf(el);
    const lines = [], visible = [];
    for (const r of raw) {
      const box = { left: Math.max(clip.left, own?.left ?? -1e6), right: Math.min(clip.right, own?.right ?? 1e6), top: Math.max(clip.top, own?.top ?? -1e6), bottom: Math.min(clip.bottom, own?.bottom ?? 1e6) };
      const v = { left: Math.max(r.left, box.left), right: Math.min(r.right, box.right), top: Math.max(r.top, box.top), bottom: Math.min(r.bottom, box.bottom) };
      if (own && (r.bottom > own.bottom + 2 || r.right > own.right + 2) && v.right - v.left < 1) continue;
      lines.push(r);
      if (v.right - v.left > 1 && v.bottom - v.top > 1) visible.push({ ...v, width: v.right - v.left, height: v.bottom - v.top });
    }
    if (lines.length) texts.push({ el, lines, visible });
  }

  for (const { el, lines } of texts) {
    const s = getComputedStyle(el);
    const intentional = s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none' && s.webkitLineClamp;
    const clip = clipOf(el);
    if (clip.right - clip.left < 4 || clip.bottom - clip.top < 4) continue;
    // Clipped: part of a line is cut by an overflow-hidden ancestor (scrollers and carousels excluded).
    if (!intentional && !clip.scroller) {
      const cut = lines.find(r => r.right > clip.left + 2 && r.left < clip.right - 2 && r.bottom > clip.top + 2 && r.top < clip.bottom - 2
        && (r.right > clip.right + 2 || r.left < clip.left - 2 || r.bottom > clip.bottom + 3 || r.top < clip.top - 3));
      if (cut) add('text-clipped', el, `cut by ${clip.by ? clip.by.tagName.toLowerCase() + '.' + String(clip.by.className).split(' ')[0] : '?'} (${Math.round(Math.max(cut.right - clip.right, clip.left - cut.left, cut.bottom - clip.bottom, clip.top - cut.top))}px)`);
    }
    // Spill: text runs outside its own block box (long words, nowrap labels in narrow buttons).
    const block = blockOf(el).getBoundingClientRect();
    const spill = Math.max(...lines.map(r => Math.max(r.right - block.right, block.left - r.left)));
    if (spill > 3 && !intentional) add('text-spill', el, `${Math.round(spill)}px outside its box (${Math.round(block.width)}px wide)`);
  }

  // Overlap between unrelated text lines.
  const boxes = texts.flatMap(({ el, visible }) => visible.map(r => ({ el, r })));
  const rowsMap = new Map();
  for (const box of boxes) for (let y = Math.floor(box.r.top / 80); y <= Math.floor(box.r.bottom / 80); y++) (rowsMap.get(y) || rowsMap.set(y, []).get(y)).push(box);
  const pairSeen = new Set();
  for (const bucket of rowsMap.values()) for (let i = 0; i < bucket.length; i++) for (let j = i + 1; j < bucket.length; j++) {
    const a = bucket[i], b = bucket[j];
    if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 4 && h > Math.min(a.r.height, b.r.height) * 0.35) {
      const key = [a.el, b.el].map(describe).join('~');
      if (pairSeen.has(key)) continue;
      pairSeen.add(key);
      add('text-overlap', a.el, `overlaps “${(b.el.innerText || '').trim().slice(0, 40)}” (${describe(b.el)})`);
    }
  }

  // Text covered by a painted element drawn above it (ornaments, images, cards).
  const painted = el => {
    if (el instanceof SVGElement || /^(IMG|CANVAS|VIDEO|PICTURE)$/.test(el.tagName)) return true;
    const s = getComputedStyle(el);
    const alpha = s.backgroundColor.match(/[\d.]+/g);
    return s.backgroundImage !== 'none' || (alpha && (alpha.length < 4 || Number(alpha[3]) > 0.15) && s.backgroundColor !== 'rgba(0, 0, 0, 0)');
  };
  for (const { el, visible } of texts) {
    for (const r of visible.slice(0, 4)) {
      for (const x of [r.left + 3, (r.left + r.right) / 2, r.right - 3]) {
        const y = (r.top + r.bottom) / 2;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const top = document.elementFromPoint(x, y);
        if (!top || top === el || el.contains(top) || top.contains(el) || top.closest('[data-qa-fixed]')) continue;
        if (painted(top)) { add('text-covered', el, `under ${describe(top)}`); break; }
      }
    }
  }

  // Images stretched out of their aspect ratio.
  for (const img of document.querySelectorAll('img')) {
    if (!img.complete || !img.naturalWidth || getComputedStyle(img).objectFit !== 'fill') continue;
    const r = img.getBoundingClientRect(), w = img.offsetWidth, h = img.offsetHeight; // offset size ignores rotate()
    if (w < 24 || h < 24 || r.bottom < 0 || r.top > innerHeight) continue;
    const ratio = (w / h) / (img.naturalWidth / img.naturalHeight);
    if (Math.abs(ratio - 1) > 0.04) add('image-stretched', img, `${w}x${h} from ${img.naturalWidth}x${img.naturalHeight}`);
  }
  return out;
}

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let y = 0; y < document.documentElement.scrollHeight; y += Math.round(innerHeight * 0.8)) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
    scrollTo(0, 0);
    await new Promise(r => setTimeout(r, 400));
  });
}

async function auditPage(context, path, width, language) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(base + path, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => page.waitForLoadState('load'));
    await settle(page);
    // elementFromPoint must see every layer, including pointer-events:none text and ornaments.
    await page.addStyleTag({ content: '*, *::before, *::after { pointer-events: auto !important; }' });
    // Fixed/sticky chrome (navbar, chat) is measured at the top, never counted as covering content, then hidden while scrolling.
    await page.evaluate(() => { for (const el of document.querySelectorAll('body *')) if (/fixed|sticky/.test(getComputedStyle(el).position)) el.setAttribute('data-qa-fixed', ''); });
    const findings = await page.evaluate(measure);
    await page.evaluate(() => { for (const el of document.querySelectorAll('[data-qa-fixed]')) el.style.visibility = 'hidden'; });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = innerHeightStep(width); y < height; y += innerHeightStep(width)) {
      await page.evaluate(top => scrollTo(0, top), y);
      await page.waitForTimeout(120);
      findings.push(...(await page.evaluate(measure)));
    }
    await page.evaluate(() => { for (const el of document.querySelectorAll('[data-qa-fixed]')) el.style.visibility = ''; scrollTo(0, 0); });
    let shot = null;
    if (shotWidths.includes(width)) {
      shot = `shots/${path.replace(/^\//, '').replace(/\//g, '__') || 'home'}--${width}-${language}.jpg`;
      await page.screenshot({ path: join(output, shot), fullPage: true, type: 'jpeg', quality: 45, animations: 'disabled' }).catch(() => { shot = null; });
    }
    return { path, width, language, findings, errors, shot };
  } finally {
    await page.close();
  }
}
const innerHeightStep = width => (width < 768 ? 700 : 800);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
try {
  const jobs = widths.flatMap(width => ['id', 'en'].map(language => ({ width, language })));
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { width, language } = job;
      const context = await browser.newContext({ viewport: { width, height: width < 768 ? 800 : 900 }, reducedMotion: 'reduce', isMobile: width < 768, hasTouch: width < 768, deviceScaleFactor: 1 });
      await context.route(/\/api\//, route => { const [status, body] = respond(route.request().url()); return route.fulfill({ status, contentType: 'application/json', body }); });
      await context.addInitScript(lang => { try { sessionStorage.setItem('smk-telkom-language', lang); localStorage.setItem('smk-telkom-language', lang); } catch { /* storage optional */ } }, language);
      for (const path of routes) {
        const result = await auditPage(context, path, width, language).catch(error => ({ path, width, language, findings: [], errors: [`audit failed: ${error.message}`] }));
        results.push(result);
        process.stdout.write(`${width} ${language} ${path}: ${result.findings.length} findings${result.errors.length ? `, ${result.errors.length} page errors` : ''}\n`);
      }
      await context.close();
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.QA_WORKERS || 4) }, worker));
} finally {
  await browser.close();
}

// Group identical findings across widths and languages.
const groups = new Map();
for (const result of results) for (const finding of result.findings) {
  const key = `${finding.type}|${result.path}|${finding.where}|${finding.text}`;
  const group = groups.get(key) || groups.set(key, { ...finding, path: result.path, at: [] }).get(key);
  group.at.push(`${result.width}${result.language}`);
}
const report = { base, widths, routes, generated: new Date().toISOString(), groups: [...groups.values()], errors: results.filter(r => r.errors.length).map(r => ({ path: r.path, width: r.width, language: r.language, errors: r.errors })), shots: results.filter(r => r.shot).map(r => r.shot) };
await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2));
const counts = report.groups.reduce((acc, g) => ({ ...acc, [g.type]: (acc[g.type] || 0) + 1 }), {});
console.log(`\n${results.length} page renders, ${report.groups.length} distinct findings`, counts, `\nReport: ${join(output, 'report.json')}`);
if (process.env.QA_STRICT && report.groups.length) process.exitCode = 1;
