/* global document, getComputedStyle, innerWidth, innerHeight, scrollTo, HTMLInputElement */
// Mobile layout regressions: page overflow, paragraph tracking, rich-text tables, calendar callout, NEXA reminder,
// ribbon size, SPMB schedule, announcement summaries, achievement titles, footer visitor counter, campus hotspots.
// Content comes from the shared mock API (short, long and unbroken texts), never ideal data only.
// Run against `npm run preview` (QA_URL) or a dev server; PLAYWRIGHT_MODULE points at a playwright(-core) install.
import assert from 'node:assert/strict';
import { respond } from './fixtures/public-api-mock.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const widths = [320, 360, 375, 390, 393, 412, 414, 430, 480, 600];
const glyphs = new Set();
const lines = el => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight);

try {
  for (const width of widths) for (const language of ['id', 'en']) {
    const context = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });
    await context.route(url => url.pathname.startsWith('/api/'), route => { const [status, body] = respond(route.request().url()); return route.fulfill({ status, headers: { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true' }, contentType: 'application/json', body }); });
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
    // Leaving an empty form field shows a validation message; the close button must still work on the first tap.
    const toggle = page.locator('button[aria-controls="stela-widget-panel"]');
    await toggle.tap();
    await page.locator('#stela-widget-panel input').first().tap();
    await page.locator('#stela-widget-panel button[aria-label]').first().tap();
    await page.waitForTimeout(300);
    check(await toggle.getAttribute('aria-expanded') === 'false', `${tag}: NEXA close button needs a second tap after the form field`);

    for (const path of ['/', '/kalender', '/berita', '/bkk', '/jurusan', '/profil-sekolah', '/spmb', '/pengumuman', '/prestasi', '/fasilitas']) {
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
      if (result.wave) {
        check(result.canvases === 1 && result.glyph >= 19, `${tag} ${path}: ribbon has ${result.canvases} canvases with ${result.glyph.toFixed(1)}px text`);
        glyphs.add(result.glyph.toFixed(1));
      }

      if (path === '/') {
        // One long achievement title must not stretch the carousel under every short card.
        const titles = await page.$$eval('#prestasi h3', (els, fn) => els.map(new Function(`return ${fn}`)()), lines.toString());
        check(titles.length && Math.max(...titles) <= 3.1, `${tag} /: achievement titles run to ${Math.max(...titles).toFixed(1)} lines`);
        // Visitor counter rows stay on one line instead of wrapping inside the Menu column.
        const rows = await page.$$eval('footer dl > div', (els, fn) => els.map(new Function(`return ${fn}`)()), lines.toString());
        check(rows.length === 3 && Math.max(...rows) < 1.6, `${tag} /: footer visitor rows wrap to ${Math.max(...rows).toFixed(1)} lines`);
      }
      if (path === '/spmb') {
        // The schedule stacks into labelled cards: nothing hides in a sideways scroller.
        const table = await page.$eval('.spmb-wave-table-wrap', el => ({ hidden: el.scrollWidth - el.clientWidth, labels: [...el.querySelectorAll('td[data-label]')].filter(td => getComputedStyle(td, '::before').content.length > 2).length, cells: el.querySelectorAll('td[data-label]').length }));
        check(table.hidden <= 1 && table.cells && table.labels === table.cells, `${tag} /spmb: schedule hides ${table.hidden}px sideways, ${table.labels}/${table.cells} labelled cells`);
      }
      if (path === '/fasilitas') {
        // Every School Tour hotspot answers a tap on its own pin; no neighbouring label may swallow it.
        const { blocked, seen, total } = await page.evaluate(async () => {
          const viewport = document.querySelector('.campus-viewport');
          viewport.scrollIntoView({ block: 'center' });
          const missed = new Set(), seen = new Set();
          for (let step = 0; step <= 10; step++) {
            // The map pans with a transform behind overflow: clip, driven by the range slider (not scrollLeft).
            const slider = document.querySelector('.campus-slider');
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(slider, String(step * 100));
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            await new Promise(r => setTimeout(r, 250));
            for (const pin of document.querySelectorAll('[data-campus-hotspot]')) {
              const v = viewport.getBoundingClientRect(), r = pin.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * .75;
              if (!(x > v.left && x < v.right && y > 80 && y < innerHeight)) continue;
              seen.add(pin);
              // Fixed chrome (navbar, NEXA bubble) floats over the map by design; scrolling moves it off a pin.
              const hit = document.elementFromPoint(x, y);
              let floating = false;
              for (let el = hit; el && !floating; el = el.parentElement) floating = getComputedStyle(el).position === 'fixed';
              if (!floating && hit?.closest('[data-campus-hotspot]') !== pin) missed.add(pin.getAttribute('aria-label'));
            }
          }
          return { blocked: [...missed], seen: seen.size, total: document.querySelectorAll('[data-campus-hotspot]').length };
        });
        check(total && seen === total, `${tag} /fasilitas: panning reached only ${seen}/${total} hotspots`);
        check(!blocked.length, `${tag} /fasilitas: hotspots covered by another label: ${blocked.join(', ')}`);
      }
      if (path === '/pengumuman') {
        const summaries = await page.$$eval('[data-announcement-summary]', (els, fn) => els.map(el => ({ lines: new Function(`return ${fn}`)()(el), weight: Number(getComputedStyle(el).fontWeight) })), lines.toString());
        check(summaries.length && summaries.every(s => s.lines <= 3.1 && s.weight <= 600), `${tag} /pengumuman: announcement summaries ${JSON.stringify(summaries.find(s => s.lines > 3.1 || s.weight > 600))}`);
      }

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

// The ribbon is one fixed-size canvas on phones: its text never grows or shrinks with the screen.
check(glyphs.size === 1, `ribbon text size changes across phone widths: ${[...glyphs].join(', ')}px`);
assert.deepEqual(failures, [], `Mobile layout problems:\n${failures.join('\n')}`);
console.log(`Mobile layout OK: 10 pages x ${widths.length} widths x ID/EN, NEXA reminder and close, ribbon, SPMB schedule, announcements, achievements, footer, campus hotspots, rich-text tables.`);
