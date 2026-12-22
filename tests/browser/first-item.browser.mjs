// Browser check (i2mint/zodal-ui-shadcn#43): on a phone (390 by 844), a collection page built from the
// bar, the selection bar, the filter sheet and the generated view shows its first item within the top
// 30% of the screen, as a list and as a grid, grouped or not, while selecting, and it does not move
// when the filter sheet opens. The same page with its filters inline fails that, which shows that the
// measure can fail and what the sheet is for.
//
// Run: pnpm test:browser (needs a Chromium for playwright-core: `npx playwright-core install
// chromium` once; with `webkit` installed too, it also runs in the engine of an iPhone, where a long
// name overflows a `select` that Chromium shrinks). Not part of `pnpm test`, so CI does not need a browser.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'tsup';
import { chromium, webkit } from 'playwright-core';
import { classesOf, setOf, tailwind, themeOf } from './theme.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'zodal-first-item-'));
const SCREEN = { width: 390, height: 844 };
const LIMIT = 0.3 * SCREEN.height;
let browser;
let failures = 0;
const check = (ok, message) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures += 1;
};

/** Where the first item and its name are, whether the page is wider than the screen, and the open sheet. */
const measure = () => {
  const box = (el) => el && (({ top, bottom, left, right }) => ({ top, bottom, left, right }))(el.getBoundingClientRect());
  const item = document.querySelector('[data-role="list-item"], [data-role="card"]');
  const sheet = document.querySelector('[role="dialog"]');
  return {
    item: box(item),
    label: box(item?.querySelector('[data-role="label"]')),
    text: item?.querySelector('[data-role="label"]')?.textContent,
    wide: document.documentElement.scrollWidth,
    sheet: box(sheet),
    placement: sheet?.closest('[data-zodal-sheet]')?.getAttribute('data-zodal-sheet') ?? sheet?.querySelector('[data-zodal-sheet]')?.getAttribute('data-zodal-sheet'),
    scrolls: [sheet, ...(sheet?.querySelectorAll('*') ?? [])].some((e) => e && e.scrollHeight > e.clientHeight + 100 && /auto|scroll/.test(getComputedStyle(e).overflowY)),
    switcher: box(document.querySelector('[data-zodal-view-switcher] > *')),
    filterButton: box(document.querySelector('button[aria-label="Filter"]')),
    checkboxes: document.querySelectorAll('[data-role="list-item"] input[type=checkbox], [data-role="card"] input[type=checkbox]').length,
    filters: sheet?.querySelector('[data-role="filters"]')?.children.length ?? 0,
  };
};

try {
  await build({
    entry: { page: join(here, 'first-item.page.ts') }, outDir: out, format: ['iife'], platform: 'browser',
    noExternal: [/.*/], env: { NODE_ENV: 'production' }, silent: true, config: false, dts: false,
  });
  for (const engine of [chromium, webkit]) {
    if (engine === webkit && !existsSync(webkit.executablePath())) {
      console.log('skip webkit: not installed (npx playwright-core install webkit)');
      continue;
    }
    console.log(engine.name());
    browser = await engine.launch();
    const page = await browser.newPage({ viewport: SCREEN, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => check(false, `the page threw: ${error.message}`));
    await page.setContent('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style id="tw"></style></head><body><div id="root"></div></body></html>');
    await page.addScriptTag({ content: readFileSync(join(out, 'page.global.js'), 'utf8') });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });

    const theme = themeOf(setOf(20));
    const compiled = new Set();
    const show = async (kind, shown = {}) => {
      await page.evaluate(([k, s]) => globalThis.__show(k, s), [kind, shown]);
      for (const c of await classesOf(page)) compiled.add(c);
      await page.evaluate((css) => { document.getElementById('tw').textContent = css; }, await tailwind(theme, [...compiled]));
      return page.evaluate(measure);
    };
    const px = (n) => `${Math.round(n)}px`;

    for (const kind of ['list', 'grid']) {
      for (const [state, shown] of [['at rest', {}], ['grouped', { grouped: true }], ['selecting', { selecting: true }]]) {
        const at = await show(kind, shown);
        check(at.text === 'Recording 0' && at.label.bottom <= LIMIT, `${kind}, ${state}: the first item's name is within the top 30% (item from ${px(at.item.top)}, name to ${px(at.label.bottom)}, limit ${px(LIMIT)})`);
        if (shown.selecting) check(at.checkboxes > 1, `${kind}, ${state}: the items have their checkboxes (${at.checkboxes})`);
        check(at.wide <= SCREEN.width, `${kind}, ${state}: nothing is wider than the screen (${px(at.wide)})`);
      }
      const rest = await show(kind);
      const open = await show(kind, { sheet: true });
      check(open.item.top === rest.item.top, `${kind}: opening the filters does not move the first item`);
      check(open.placement === 'bottom' && open.filters > 3 && open.sheet.top >= 0 && open.sheet.bottom <= SCREEN.height && open.sheet.right <= SCREEN.width, `${kind}: the sheet holds the generated filters (${open.filters}) and is within the screen (${px(open.sheet.top)} to ${px(open.sheet.bottom)})`);
    }
    const tall = await show('list', { sheet: true, tallSheet: true });
    check(tall.sheet.top >= 0.1 * SCREEN.height && tall.sheet.bottom <= SCREEN.height && tall.scrolls, `a sheet with more than fits leaves some of the page in view and scrolls inside itself (from ${px(tall.sheet.top)})`);
    const long = await show('list', { longName: true });
    check(long.wide <= SCREEN.width && long.switcher.right <= long.filterButton.left, `a view with a long name in the menu stays beside the filter button (to ${px(long.switcher.right)}, the button from ${px(long.filterButton.left)}, page ${px(long.wide)})`);
    const inline = await show('list', { inlineFilters: true });
    check(inline.item.top > LIMIT, `with the filters inline instead, the first item is pushed below (${px(inline.item.top)})`);
    await browser.close();
  }
} finally {
  await browser?.close();
  rmSync(out, { recursive: true, force: true });
}
console.log(failures === 0 ? 'first item: all checks passed' : `first item: ${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
