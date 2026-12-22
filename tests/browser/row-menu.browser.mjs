// Browser check for RowMenu inside a modal (i2mint/zodal-ui-shadcn#53): in headless Chromium, the
// focus goes into the menu and the arrow keys move it, with Radix's own FocusScope around the row
// (jsdom does not interrupt a focus change as a browser does, so it cannot show the trap pulling the
// focus back), also with React rooted at the document, and in a native modal <dialog>, which makes
// the rest of the page inert. Then a bar's "more" menu in each overlay that could cover or displace
// it: a high z-index, a popover, a dialog moved by a transform, a trap that takes outside presses.
//
// Run: pnpm test:browser (needs a Chromium for playwright-core).
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'tsup';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'zodal-row-menu-'));
let browser;
let failures = 0;
const check = (ok, message) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures += 1;
};

try {
  await build({
    entry: { page: join(here, 'row-menu.page.ts') }, outDir: out, format: ['iife'], platform: 'browser',
    noExternal: [/.*/], env: { NODE_ENV: 'production' }, silent: true, config: false, dts: false,
  });
  browser = await chromium.launch();
  const script = readFileSync(join(out, 'page.global.js'), 'utf8');
  let page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent('<!doctype html><html><head><style>.fixed{position:fixed}.inset-0{inset:0}</style></head><body><div id="root"></div></body></html>');
  await page.addScriptTag({ content: script });
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.id ?? document.activeElement?.textContent);
  const entry = () => page.evaluate(() => document.activeElement?.textContent);

  /** Open the menu from `press`, move with the arrow keys, close with Escape, run an entry with a click. */
  const exercise = async (label, press) => {
    await press();
    await page.getByRole('menu').waitFor();
    check((await entry()) === 'Use', `${label}: opening puts the focus on the first entry (${await entry()})`);
    await page.keyboard.press('ArrowDown');
    check((await entry()) === 'Rename', `${label}: the arrow keys move it (${await entry()})`);
    await page.keyboard.press('Escape');
    check((await page.getByRole('menu').count()) === 0 && (await focused()) === label, `${label}: Escape closes it and refocuses the button (${await focused()})`);
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click({ timeout: 5_000 }).catch(() => {});
    check((await page.evaluate(() => globalThis.ran.at(-1))) === `${label}:rename`, `${label}: an entry takes a click`);
  };

  await page.locator('#field').focus();
  await page.evaluate(() => document.getElementById('outside').focus());
  check((await focused()) === 'field', `the trap holds the focus (${await focused()})`);
  await exercise('trap', () => page.getByRole('button', { name: 'trap' }).click());
  // Safari leaves the focus where it was when a button is pressed: a click that moves no focus.
  await page.locator('#field').focus();
  await page.evaluate(() => document.querySelector('[aria-label=trap]').click());
  await page.getByRole('menu').waitFor();
  check((await entry()) === 'Use', `trap: also when the press did not focus the button (${await entry()})`);
  await page.keyboard.press('Escape');

  await page.evaluate(() => document.getElementById('outside').click());
  await exercise('native', () => page.getByRole('button', { name: 'native' }).click());
  check(await page.evaluate(() => document.querySelector('dialog').open), 'native: its Escape did not close the dialog');

  for (const kind of ['overlay', 'popover', 'shown', 'modal', 'capturing']) {
    await page.evaluate((k) => globalThis.show(k), kind);
    const button = page.getByRole('button', { name: kind, exact: true });
    await button.waitFor();
    await exercise(kind, () => button.click());
    await button.click();
    const [at, list] = [await button.boundingBox(), await page.getByRole('menu').boundingBox()];
    check(Math.abs(list.y - (at.y + at.height + 4)) < 1 && list.x >= 8, `${kind}: the menu is under its button (${JSON.stringify([at.x, at.y, list.x, list.y].map(Math.round))})`);
    await page.mouse.click(790, 590);
    check((await page.getByRole('menu').count()) === 0 && (await button.isVisible()), `${kind}: a press outside closes the menu, and only the menu`);
  }

  page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent('<!doctype html><html><head></head><body></body></html>');
  await page.addScriptTag({ content: script });
  await page.locator('#field').waitFor();
  await exercise('document', () => page.getByRole('button', { name: 'document' }).click());
} finally {
  await browser?.close();
  rmSync(out, { recursive: true, force: true });
}

if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log('row menu: all checks passed');
