/* global document, getComputedStyle, innerWidth, scrollTo */
// Mobile layout regressions: page overflow, paragraph tracking, rich-text tables, calendar callout, NEXA reminder, ribbon band.
// Run against `npm run preview` (QA_URL) or a dev server; PLAYWRIGHT_MODULE points at a playwright(-core) install.
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

try {
  for (const width of [320, 360, 390, 430]) for (const language of ['id', 'en']) {
    const context = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    await context.route(/\/api\//, route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' }, contentType: 'application/json', body: /\/api\/events\b/.test(route.request().url()) ? '{"data":[],"pagination":{"pages":1}}' : '{"data":null}' }));
    await context.addInitScript(lang => sessionStorage.setItem('smk-telkom-language', lang), language);
    const page = await context.newPage();
    const tag = `${width}px ${language}`;

    // The NEXA reminder sits beside the chat bubble on phones instead of stacking over page content.
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    const reminder = await page.waitForSelector('aside[aria-label]', { timeout: 6000 }).then(el => el.boundingBox()).catch(() => null);
    const bubble = await page.locator('button[aria-controls="stela-widget-panel"]').boundingBox();
    check(reminder, `${tag}: NEXA reminder did not appear`);
    if (reminder) {
      check(reminder.x + reminder.width <= bubble.x, `${tag}: NEXA reminder overlaps the chat bubble`);
      check(reminder.y + reminder.height >= bubble.y + bubble.height / 2 && reminder.x >= 0, `${tag}: NEXA reminder is stacked above the bubble (${Math.round(reminder.y)}px)`);
    }

    for (const path of ['/', '/kalender', '/berita', '/bkk', '/jurusan', '/profil-sekolah']) {
      await page.goto(base + path, { waitUntil: 'networkidle' });
      await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } scrollTo(0, 0); await document.fonts.ready; });
      const result = await page.evaluate(() => {
        const wide = [...document.querySelectorAll('main p, main li, main dd')].filter(el => {
          const s = getComputedStyle(el), text = el.innerText.trim();
          return text.length > 60 && el.getBoundingClientRect().width > 0 && (parseFloat(s.letterSpacing) || 0) / parseFloat(s.fontSize) > .05;
        }).map(el => el.innerText.trim().slice(0, 40));
        const wave = document.querySelector('[data-wave-marquee]');
        // Rendered size of the ribbon text: the shared desktop canvas, scaled, never a shrunken or redrawn copy.
        const canvases = wave ? [...wave.querySelectorAll('svg')] : [];
        const glyph = canvases.length ? parseFloat(getComputedStyle(canvases[0]).fontSize) * canvases[0].getBoundingClientRect().width / canvases[0].viewBox.baseVal.width : 0;
        return { overflow: document.documentElement.scrollWidth - innerWidth, wide, wave: wave ? wave.getBoundingClientRect().height : 0, canvases: canvases.length, glyph };
      });
      check(result.overflow <= 0, `${tag} ${path}: page scrolls sideways by ${result.overflow}px`);
      check(!result.wide.length, `${tag} ${path}: paragraphs keep wide tracking: ${result.wide.slice(0, 2).join(' | ')}`);
      check(result.wave < 140, `${tag} ${path}: ribbon band is ${Math.round(result.wave)}px tall`);
      if (result.wave) check(result.canvases === 1 && result.glyph >= 17.4, `${tag} ${path}: ribbon has ${result.canvases} canvases with ${result.glyph.toFixed(1)}px text`);

      if (path === '/kalender') {
        const callout = await page.waitForSelector('#calendar-panel + div h3', { timeout: 10000 })
          .then(h3 => h3.evaluate(el => el.parentElement.getBoundingClientRect().width)).catch(() => 0);
        check(callout >= 180, `${tag} /kalender: callout text column is only ${Math.round(callout)}px wide`);
      }
      if (path === '/berita') {
        // A real announcement table: names must wrap at spaces, never mid-word.
        const split = await page.evaluate(() => {
          const host = document.createElement('div');
          host.className = 'rich-content';
          host.style.width = '320px';
          host.innerHTML = '<table><tr><th>No</th><th>Nama Lengkap</th><th>Jenjang Pendidikan Terakhir</th><th>Jurusan Pendidikan</th></tr><tr><td>1</td><td>Muhammad Iqbal Sukma Aji</td><td>Magister</td><td>Teknologi Informasi</td></tr></table>';
          document.querySelector('main').append(host);
          const broken = [...host.querySelectorAll('td, th')].flatMap(cell => [...cell.textContent.matchAll(/\S+/g)].filter(match => {
            const range = document.createRange();
            range.setStart(cell.firstChild, match.index); range.setEnd(cell.firstChild, match.index + match[0].length);
            return new Set([...range.getClientRects()].map(r => Math.round(r.top))).size > 1;
          }).map(match => match[0]));
          host.remove();
          return broken;
        });
        check(!split.length, `${tag}: rich-text table splits words: ${split.join(', ')}`);
      }
    }

    await context.close();
  }
} finally {
  await browser.close();
}

assert.deepEqual(failures, [], `Mobile layout problems:\n${failures.join('\n')}`);
console.log('Mobile layout OK: 6 pages x 4 widths x ID/EN, NEXA reminder, rich-text tables.');
