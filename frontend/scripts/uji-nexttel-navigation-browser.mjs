/* global document, window */
// Regression: NextTel "back to NextTel home" button, and no button covered by another element, on every Quiz/Game stage.
// Needs a running frontend (QA_URL) and Playwright (PLAYWRIGHT_MODULE). QA_OUTPUT saves screenshots.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { CODE_HINT, OPTIC_SOLUTION } from '../src/features/nexttel-game/engine.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:5173';
const output = process.env.QA_OUTPUT;
const widths = (process.env.QA_WIDTHS || '320,360,375,390,393,412,414,430,600,768,1024,1280,1440,1920').split(',').map(Number);
const SHOTS = [320, 390, 768, 1024, 1440];
const COPY = {
  id: { home: 'Kembali ke Beranda NextTel', start: 'Mulai sekarang', next: 'Lanjut', done: 'Selesai', missions: 'Mulai Misi', stage: 'Next Stage', results: 'Lihat Hasil', run: 'Jalankan', back: 'Kembali', mode: 'Mau Jawab Pertanyaan Versi Apa?' },
  en: { home: 'Back to NextTel Home', start: 'Start Now', next: 'Next', done: 'Complete', missions: 'Start Missions', stage: 'Next Stage', results: 'See Results', run: 'Run', back: 'Back', mode: 'Which Version Do You Want to Play?' },
};
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const failures = new Set();
const errors = [];
let checks = 0;

async function run(width, lang) {
  const copy = COPY[lang];
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 780 : 900 }, reducedMotion: 'reduce', hasTouch: width < 1024 });
  await context.addInitScript((value) => sessionStorage.setItem('smk-telkom-language', value), lang);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(/\/rest\/v1\//, (route) => route.fulfill({ json: [] }));
  await page.route(/\/(functions\/v1|api)\/nexttel(?:\?|$)/, (route) => route.fulfill({ json: { explanation: 'QA', strengths: ['QA'], learningSuggestions: ['QA'] } }));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();

  const check = async (stage) => {
    checks += 1;
    const at = `${lang} ${width}px ${stage}`;
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    if (output && SHOTS.includes(width)) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${output}/${lang}-${width}-${stage}.png`, fullPage: true });
    }
    const found = await page.evaluate(() => {
      const bad = [];
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth) bad.push('horizontal overflow');
      for (const node of document.querySelectorAll('.nexttel-page :is(button, summary, input[type=range])')) {
        if (!node.checkVisibility()) continue;
        node.scrollIntoView({ block: 'center', behavior: 'instant' });
        const box = node.getBoundingClientRect();
        const covered = [[.5, .5], [.2, .25], [.8, .25], [.2, .75], [.8, .75]].some(([x, y]) => {
          const hit = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y);
          return !node.contains(hit);
        });
        if (covered || box.left < -1 || box.right > window.innerWidth + 1) bad.push(`covered or clipped: ${(node.getAttribute('aria-label') || node.textContent).trim().slice(0, 40)}`);
      }
      window.scrollTo(0, 0);
      return bad;
    });
    for (const problem of found) failures.add(`${at}: ${problem}`);
    const homes = await button(copy.home).count();
    const expected = stage === 'select' ? 0 : 1;
    if (homes !== expected) failures.add(`${at}: expected ${expected} home button, found ${homes}`);
  };

  const goHome = async (stage) => {
    if (!await button(copy.home).count()) return false;
    await click(copy.home);
    await page.getByRole('heading', { name: copy.mode }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/nexttel', `${stage}: home stays on NextTel`);
    return true;
  };
  const openSelect = async () => {
    await page.goto(`${base}/nexttel`);
    await page.getByRole('heading', { name: copy.mode }).waitFor();
  };
  const card = (index) => page.locator('.ntg-mode__card').nth(index);

  // Quiz: intro → 8 questions → result.
  await openSelect();
  await check('select');
  await card(0).click();
  await button(copy.start).waitFor();
  await check('quiz-intro');
  if (await goHome('quiz-intro')) await card(0).click();
  await click(copy.start);
  for (let index = 0; index < 8; index += 1) {
    await page.locator('.nexttel-option').first().click();
    if (index === 0 || index === 7) await check(`quiz-q${index + 1}`);
    if (index === 1) { await click(copy.back); await click(copy.next); await page.locator('.nexttel-option').first().click(); }
    await click(index === 7 ? copy.done : copy.next);
  }
  await page.locator('.nexttel-result__explanation > p').first().waitFor();
  await check('quiz-result');
  await goHome('quiz-result');

  // Game: intro → 8 missions → result.
  await openSelect();
  await card(1).click();
  await button(copy.missions).waitFor();
  await check('game-intro');
  if (await goHome('game-intro')) await card(1).click();
  await click(copy.missions);
  for (const index of [1, 2, 3]) {
    await check(`game-m${index}`);
    await page.locator('.ntg-card').first().click();
    // Each mission change auto-scrolls the stage; the home button must stay clear of the sticky navbar.
    await page.waitForTimeout(200);
    const clear = await button(copy.home).evaluate((node) => { const box = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(box.left + box.width / 2, box.top + 4)); });
    if (!clear) failures.add(`${lang} ${width}px after game-m${index}: home button hidden by auto-scroll`);
  }
  await check('game-m4');
  const start = await page.evaluate(() => JSON.parse(localStorage.getItem('smk-telkom-nexttel-game')).answers.m4.current);
  for (const [index, node] of ['A', 'B', 'C', 'D'].entries()) {
    for (let turn = (OPTIC_SOLUTION[node] - start[node] + 4) % 4; turn > 0; turn -= 1) {
      const target = page.locator('.ntg-optic__node').nth(index);
      if (await target.isEnabled()) await target.click();
    }
  }
  await click(copy.stage);
  await check('game-m5');
  await page.locator('.ntg-toggle').nth(0).click();
  await page.locator('.ntg-toggle').nth(1).click();
  await click(copy.stage);
  await check('game-m6');
  const order = ['forward', 'turn', 'pickup', 'jump'];
  for (const [index, block] of CODE_HINT.entries()) {
    await page.locator('.ntg-code__palette button').nth(order.indexOf(block.type)).click();
    const added = page.locator('.ntg-code__program > li').nth(index);
    if (block.type === 'forward') await added.locator('input').fill(String(block.steps));
    if (block.type === 'turn') { await added.locator('select').selectOption(block.dir); await added.locator('input').fill(String(block.times)); }
  }
  await click(copy.run);
  await check('game-m6-solved');
  await click(copy.stage);
  await check('game-m7');
  await click(copy.stage);
  for (let index = 0; index < 4; index += 1) {
    await page.locator('.ntg-match__item--left').nth(index).click();
    await page.locator('.ntg-match__item--right').nth(index).click();
  }
  await check('game-m8');
  // Leaving mid-game keeps the progress.
  if (await goHome('game-m8')) { await card(1).click(); await button(copy.results).waitFor(); }
  // The in-stage Back button still means "previous step".
  await click(copy.back);
  await page.locator('.ntg-ratings').waitFor();
  await click(copy.stage);
  await click(copy.results);
  await page.locator('.ntg-result__banner').waitFor();
  await check('game-result');
  await goHome('game-result');
  await context.close();
}

try {
  for (const width of widths) {
    for (const lang of ['id', 'en']) {
      try { await run(width, lang); } catch (error) { failures.add(`${lang} ${width}px flow stopped: ${error.message.split('\n')[0]}`); }
    }
  }
} finally { await browser.close(); }

for (const failure of failures) console.log(failure);
console.log(`NextTel navigation: ${checks} stage checks, ${failures.size} failures, ${errors.length} page errors.`);
assert.equal(errors.length, 0, errors.join('\n'));
assert.equal(failures.size, 0);
