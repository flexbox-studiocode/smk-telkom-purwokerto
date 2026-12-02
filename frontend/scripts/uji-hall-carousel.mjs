import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../src/components/hall-of-fame/hallOfFameCarousel.js', import.meta.url), 'utf8');
const executable = source
  .replace(/export const /g, 'const ')
  .replace(/export \{[^}]+\};?/g, '');
const { getHallOfFamePerPage, getHallOfFameSlideCount, getVisibleHallOfFame } = runInNewContext(`${executable}\n({ getHallOfFamePerPage, getHallOfFameSlideCount, getVisibleHallOfFame });`);

assert.equal(getHallOfFamePerPage(1440), 3, 'Desktop must show at most three cards');
assert.equal(getHallOfFamePerPage(1366), 3, 'Laptop must show at most three cards');
assert.equal(getHallOfFamePerPage(768), 2, 'Tablet must show at most two cards');
assert.equal(getHallOfFamePerPage(390), 1, 'Mobile must show one card');

for (const perPage of [1, 2, 3]) {
  for (const length of [0, 1, 2, 3, 4, 5, 7]) {
    const items = Array.from({ length }, (_, id) => ({ id }));
    const { slideCount } = getVisibleHallOfFame(items, perPage, 0);
    assert.equal(slideCount, Math.max(1, Math.ceil(length / perPage)));
    const seen = new Set();
    for (let slide = 0; slide < slideCount; slide++) {
      const page = getVisibleHallOfFame(items, perPage, slide);
      assert.ok(page.shown.length <= perPage, 'Slide cannot exceed per-page limit');
      page.shown.forEach(item => seen.add(item.id));
    }
    assert.deepEqual([...seen].sort((a, b) => a - b), items.map(item => item.id), 'Every profile remains reachable without duplicates');
  }
}

assert.equal(getHallOfFameSlideCount(3, 3), 1, 'Exactly three desktop cards need no carousel navigation');
console.log('Hall of Fame carousel: 3/2/1 breakpoints, page counts, and every profile access pass.');