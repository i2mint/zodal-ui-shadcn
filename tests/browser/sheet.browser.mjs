// Browser check for Sheet under a finger (i2mint/zodal-ui-shadcn#75): on a phone-sized touch screen in
// headless Chromium, with real touch input (the devtools protocol, so the browser scrolls as it would),
// the page behind an open sheet stays where it is, the sheet's own content scrolls, and a swipe down
// from its top moves it along and closes it. Not covered: Safari, whose scrolling differs.
//
// Run: pnpm test:browser (needs a Chromium for playwright-core).
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'tsup';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'zodal-sheet-'));
let browser;
let failures = 0;
const check = (ok, message) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures += 1;
};
// The classes that place the sheet, as Tailwind gives them.
const css = `body{margin:0}.fixed{position:fixed}.absolute{position:absolute}.inset-0{inset:0}.inset-x-0{left:0;right:0}.inset-y-0{top:0;bottom:0}.right-0{right:0}.bottom-0{bottom:0}
.flex{display:flex}.flex-col{flex-direction:column}.max-h-\\[85vh\\]{max-height:85vh}.w-96{width:24rem}.max-w-full{max-width:80%}.overflow-y-auto{overflow-y:auto}.overscroll-contain{overscroll-behavior:contain}.touch-none{touch-action:none}.py-2{padding-block:8px}`;

try {
  await build({
    entry: { page: join(here, 'sheet.page.ts') }, outDir: out, format: ['iife'], platform: 'browser',
    noExternal: [/.*/], env: { NODE_ENV: 'production' }, silent: true, config: false, dts: false,
  });
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const load = async (into) => {
    await into.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>${css}</style></head><body><div id="root"></div></body></html>`);
    await into.addScriptTag({ content: readFileSync(join(out, 'page.global.js'), 'utf8') });
  };
  await load(page);
  const cdp = await context.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] });
  /** A finger from one point by `dy`, in steps; `during` runs before it is lifted. */
  const drag = async (x, y, dy, during, dx = 0) => {
    await touch('touchStart', x, y);
    for (let i = 1; i <= 10; i++) await touch('touchMove', x + (dx * i) / 10, y + (dy * i) / 10);
    const seen = await during?.();
    await touch('touchEnd');
    await page.waitForTimeout(250);
    return seen;
  };
  const scrollY = () => page.evaluate(() => Math.round(window.scrollY));
  const open = async (kind) => { await page.evaluate((k) => window.open_(k), kind); await page.getByRole('dialog').waitFor(); };
  const isOpen = async () => (await page.getByRole('dialog').count()) > 0;
  const body = () => page.evaluate(() => document.querySelector('[data-role=body]').scrollTop);
  const panelY = () => page.evaluate(() => Math.round(document.querySelector('[role=dialog]').getBoundingClientRect().top));
  const close = async () => { if (await isOpen()) { await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'detached' }); } };

  await drag(200, 600, -300);
  // The page glides on after the finger is lifted: wait until it stands still.
  await page.evaluate(async () => {
    for (let still = 0, last = NaN; still < 10; last = window.scrollY) {
      await new Promise(requestAnimationFrame);
      still = window.scrollY === last ? still + 1 : 0;
    }
  });
  const at = await scrollY();
  check(at > 100, `the page scrolls under a finger when no sheet is open (${at})`);

  for (const kind of ['bottom', 'bottom long', 'side', 'side long']) {
    await open(kind);
    const box = await page.getByRole('dialog').boundingBox();
    const [inX, inY] = [box.x + box.width / 2, box.y + box.height - 30];
    await drag(20, 60, 200);
    await drag(20, 100, -90);
    check((await scrollY()) === at, `${kind}: a drag on the scrim leaves the page (${await scrollY()})`);
    await drag(inX, inY, -200);
    const down = await body();
    check((await scrollY()) === at, `${kind}: so does one up on the panel (${await scrollY()})`);
    check(kind.endsWith('long') ? down > 50 : down === 0, `${kind}: its content scrolls when there is more of it (${down})`);
    if (kind.endsWith('long')) {
      await page.evaluate(() => { document.querySelector('[data-role=body]').scrollTop = 1e6; });
      await drag(inX, inY, -200);
      check((await scrollY()) === at, `${kind}: nor does one past the end of its content (${await scrollY()})`);
      await page.evaluate(() => { document.querySelector('[data-role=body]').scrollTop = 0; });
    }
    if (kind.startsWith('side')) {
      await drag(inX, 200, 300);
      check((await isOpen()) && (await scrollY()) === at, `${kind}: a swipe down does not close it`);
      check((await page.locator('[data-role=grabber]').count()) === 0, `${kind}: it has no grabber`);
    }
    await close();
    check((await scrollY()) === at, `${kind}: the page is where it was after it closes (${await scrollY()})`);
  }

  await open('bottom long');
  const top = await panelY();
  const moved = await drag(195, top + 10, 40, panelY);
  check(moved === top + 40, `a pull on the grabber moves the panel along (${moved - top})`);
  check((await isOpen()) && (await panelY()) === top, `let go early, it goes back (${(await panelY()) - top})`);
  await drag(195, top + 10, 120);
  check(!(await isOpen()), 'a longer one closes it');
  await open('bottom long');
  await drag(195, top + 200, 120);
  check(!(await isOpen()), 'also from the content, when that is at its top');
  await open('bottom long');
  await page.evaluate(() => { document.querySelector('[data-role=body]').scrollTop = 400; });
  await drag(195, top + 200, 120);
  check((await isOpen()) && (await body()) < 400, `content that is not at its top scrolls instead (${await body()})`);
  await page.evaluate(() => { document.querySelector('[data-role=body]').scrollTop = 0; });
  const range = await page.locator('#range').boundingBox();
  await drag(range.x + range.width / 2, range.y + range.height / 2, 5, undefined, 60);
  check(Number(await page.locator('#range').inputValue()) > 60, `a slider in it still moves (${await page.locator('#range').inputValue()})`);
  await close();

  await open('bottom drags');
  for (const id of ['panx', 'own', 'start']) {
    const box = await page.locator(`#${id}`).boundingBox();
    await drag(box.x + 100, box.y + 10, 120);
    check(await isOpen(), `what has a drag of its own keeps it, and the sheet stays (${id})`);
  }
  const field = await page.locator('#text').boundingBox();
  await drag(field.x + 150, field.y + 5, 0, undefined, -120);
  check((await page.locator('#text').evaluate((el) => el.scrollLeft)) > 50, 'a long text in a field moves sideways');
  await close();
  await page.evaluate(() => { document.documentElement.style.setProperty('overflow-y', 'scroll', 'important'); });
  await open('bottom');
  await page.evaluate(() => window.scrollTo(0, 0));
  await close();
  check((await scrollY()) === 0, `where the host scrolled to while it was open stays (${await scrollY()})`);
  check((await page.evaluate(() => { const { style } = document.documentElement; return style.getPropertyValue('overflow-y') + style.getPropertyPriority('overflow-y') + style.getPropertyValue('overflow-x'); })) === 'scrollimportant', "the host's own styles come back");
  await page.evaluate(() => { document.documentElement.style.cssText = '--o: auto; --p: 3px; overflow: var(--o); padding: var(--p)'; });
  await open('bottom');
  await close();
  check((await page.evaluate(() => { const { style } = document.documentElement; return `${style.overflow} ${style.padding}`; })) === 'var(--o) var(--p)', 'also those that hold a variable');
  await page.evaluate((y) => { document.documentElement.style.cssText = ''; window.scrollTo(0, y); }, at);

  await page.evaluate((k) => {
    const doc = document.querySelector('iframe').contentDocument;
    doc.head.innerHTML = document.head.innerHTML;
    window.open_(k);
  }, 'bottom frame long');
  const inFrame = page.frameLocator('iframe').getByRole('dialog');
  await inFrame.waitFor();
  await drag(195, 700, -200);
  const scrolled = await inFrame.locator('[data-role=body]').evaluate((el) => el.scrollTop);
  check(scrolled > 50, `in an iframe its content scrolls too (${scrolled})`);
  await page.evaluate(() => window.open_(''));

  await open('bottom');
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  await drag(100, 300, -200);
  const seen = () => page.evaluate(() => { const { offsetTop: y, offsetLeft: x } = window.visualViewport; return { x: Math.round(x), y: Math.round(y) }; });
  const panned = (await seen()).y;
  check(panned > 20 && (await isOpen()), `zoomed in, a finger moves what is seen (${panned})`);
  // Where a finger lands on an element, asked of the page: what is seen is a part of it, and larger.
  await page.evaluate(() => document.addEventListener('touchstart', (e) => { window.touched = e.composedPath()[0]; }, { capture: true }));
  const pointOn = async (selector) => {
    for (let y = 6; y < 840; y += 12) {
      await touch('touchStart', 120, y);
      const isOn = await page.evaluate((css) => !!window.touched?.closest?.(css), selector);
      await touch('touchCancel');
      if (isOn) return y;
    }
    return undefined;
  };
  for (let i = 0; i < 3 && (await pointOn('[role=dialog] .justify-between')) === undefined; i++) await drag(300, 500, -300); // to the panel
  for (const [what, selector] of [['title row', '[role=dialog] .justify-between'], ['content', '[data-role=body] p']]) {
    const [before, y] = [await seen(), await pointOn(selector)];
    await drag(120, y ?? 0, 0, undefined, before.x > 40 ? 90 : -90);
    const after = await seen();
    check(y !== undefined && Math.abs(after.x - before.x) > 20 && (await isOpen()), `also from the ${what}, sideways (at ${y}: ${before.x} to ${after.x})`);
  }
  const y = await pointOn('[data-role=grabber]');
  await drag(120, y ?? 0, 180);
  check(y !== undefined && !(await isOpen()), `and a swipe down on the grabber closes it (at ${y})`);
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await close();

  await drag(200, 600, -200);
  check((await scrollY()) > at, 'the page scrolls again after it closes');

  // The keyboard (#79): real Tab presses, with something to focus before and after the sheet in the page.
  const putButton = (id, where) => page.evaluate(([name, how]) => document.body[how](Object.assign(document.createElement('button'), { id: name, textContent: name })), [id, where]);
  await putButton('before', 'prepend');
  await page.evaluate(() => document.getElementById('before').focus({ preventScroll: true }));
  const focused = () => page.evaluate(() => { const el = document.activeElement; return el.id || el.getAttribute('aria-label') || el.getAttribute('role') || el.tagName; });
  const press = async (key, times) => {
    const seen = [];
    for (let i = 0; i < times; i++) { await page.keyboard.press(key); seen.push(await focused()); }
    return seen.join(' ');
  };
  await open('bottom keys');
  await putButton('after', 'append');
  check((await focused()) === 'dialog', `the focus goes into the sheet (${await focused()})`);
  const forth = await press('Tab', 5);
  check(forth === 'Close range More a Close', `Tab goes round in it (${forth})`);
  const back = await press('Shift+Tab', 4);
  check(back === 'a More range Close', `Shift+Tab too (${back})`);
  await press('Tab', 2);
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem').waitFor();
  check((await page.evaluate(() => document.activeElement.getAttribute('role'))) === 'menuitem', 'a menu opened in it has the focus for itself');
  await page.keyboard.press('Escape');
  check((await focused()) === 'More' && (await isOpen()), `and gives it back (${await focused()})`);
  await close();
  check((await focused()) === 'before', `closed, the focus is back on what opened it (${await focused()})`);

  await open('bottom odd');
  await page.evaluate(() => document.getElementById('odd').focus());
  const odd = await press('Tab', 3);
  check(odd === 'Close range Close', `a Tab that the browser takes to the page behind goes on in the sheet (${odd})`);
  await page.evaluate(() => document.getElementById('before').focus());
  const theirs = await press('Tab', 1);
  check(theirs === 'Filter', `from where the host put the focus, Tab goes on there (${theirs})`);
  await close();

  await page.evaluate(() => window.open_('bottom frame'));
  await inFrame.waitFor();
  const roleInFrame = () => page.evaluate(() => document.querySelector('iframe').contentDocument.activeElement.getAttribute('role'));
  check((await roleInFrame()) === 'dialog', `in an iframe the focus goes into it too (${await roleInFrame()})`);
  await page.evaluate(() => window.open_(''));
  await page.waitForTimeout(100);
  check((await focused()) === 'Filter', `and back out of it (${await focused()})`);

  await page.touchscreen.tap(200, 400); // from here on a finger is used, not the keyboard
  await page.locator('[data-role=filter]').tap();
  await page.getByRole('dialog').waitFor();
  await page.touchscreen.tap(200, 20);
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  check((await focused()) === 'Filter' && (await page.getByRole('tooltip').count()) === 0, `given back after a tap, it shows no tooltip (${await focused()})`);

  // Beside a dialog of the host that locks the page (#82), with a wheel: once all are closed, the page scrolls.
  /** Wait until a wheel's own animation is over, and go back to the top. */
  const still = async (on) => {
    await on.waitForTimeout(300);
    await on.evaluate(() => window.scrollTo(0, 0));
  };
  const desk = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  await load(desk);
  await desk.mouse.move(100, 300);
  for (const own of ['', 'overflow-x: hidden;']) {
    for (const steps of [['dialog that fades', 'sheet', ''], ['dialog', 'sheet', ''], ['sheet', 'dialog', ''], ['sheet', 'dialog that fades', 'sheet', ''], ['dialog that locks late', 'sheet', ''], ['sheet', 'dialog that locks late', '']]) {
      await desk.evaluate((style) => { document.body.style.cssText = style; window.scrollTo(0, 0); }, own);
      await still(desk);
      for (const step of steps) {
        await desk.evaluate((name) => window.show_(name), step);
        await desk.waitForTimeout(100); // longer than the dialog fades
        // (A dialog that lets go of the page while the sheet is open lets go of the sheet's lock too: not held then.)
        if (step !== 'sheet' || steps.includes('dialog that fades')) continue;
        await desk.mouse.wheel(0, 300);
        await desk.waitForTimeout(100);
        if (await desk.evaluate(() => window.scrollY !== 0)) check(false, `${steps.slice(0, -1).join(', then ')}, on a page with "${own}": it scrolls behind the open sheet`);
      }
      await desk.mouse.wheel(0, 300);
      const isMoved = await desk.waitForFunction(() => window.scrollY > 0, undefined, { timeout: 1000 }).then(() => true, () => false);
      check(isMoved, `${steps.slice(0, -1).join(', then ')}, all closed, on a page with "${own}": it scrolls (${await desk.evaluate(() => document.body.style.cssText)})`);
    }
  }
  for (const side of ['overflowX', 'overflowY']) for (const value of ['auto', '', 'clip']) {
    await desk.evaluate(() => { document.body.style.cssText = ''; window.scrollTo(0, 0); window.show_('sheet'); });
    await desk.waitForTimeout(60);
    await desk.evaluate(([s, v]) => { document.documentElement.style[s] = v; document.body.style[s] = v; }, [side, value]);
    await desk.evaluate(() => window.show_(''));
    await desk.waitForTimeout(60);
    await desk.mouse.wheel(0, 300);
    const isMoved = await desk.waitForFunction(() => window.scrollY > 0, undefined, { timeout: 1000 }).then(() => true, () => false);
    check(isMoved || (side === 'overflowY' && value === 'clip'), `the host set ${side} to "${value}" while a sheet was open: the page scrolls once it is closed (${await desk.evaluate(() => document.documentElement.style.cssText)})`);
    await desk.evaluate(() => { document.documentElement.style.cssText = ''; document.body.style.cssText = ''; });
  }

  // A menu of Radix, by the keyboard: it gives the focus back after the sheet has opened (#82).
  const deskFocus = () => desk.evaluate(() => { const el = document.activeElement; return el.closest('[data-zodal-sheet]') ? 'the sheet' : el.id || el.tagName; });
  await desk.locator('#radix').focus();
  await desk.keyboard.press('Enter');
  await desk.waitForTimeout(60);
  await desk.keyboard.press('Enter');
  await desk.waitForTimeout(100);
  const opened = await deskFocus();
  await desk.keyboard.press('Tab');
  const tabbed = await deskFocus();
  await desk.keyboard.press('Escape');
  await desk.waitForTimeout(60);
  check([opened, tabbed].every((at) => at === 'the sheet') && (await deskFocus()) === 'radix', `a sheet opened from a menu of Radix: the focus is in ${opened}, after Tab in ${tabbed}, closed on ${await deskFocus()}`);

  // Escape closes one thing at a time (#82), with real key presses.
  const layers = async (what, prepare, left) => {
    await prepare();
    const seen = [];
    for (const expected of left) {
      await desk.waitForTimeout(60);
      await desk.keyboard.press('Escape');
      await desk.waitForTimeout(60);
      seen.push(await desk.evaluate(() => [...document.querySelectorAll('[data-zodal-sheet] h2, :not([hidden]) > [role=listbox], dialog[open], [data-role=cancel], :popover-open:not([popover=toast])')].map((el) => (el.tagName === 'H2' ? el.textContent : el.dataset.role ? 'question' : el.id === 'popped' || el.tagName === 'DIALOG' ? el.id : 'list')).join(' ')));
      if (seen.at(-1) !== expected) break;
    }
    check(seen.join() === left.join(), `Escape, ${what}: left open, press by press: ${seen.map((s) => s || 'nothing').join(', ')}`);
    await desk.evaluate(() => { for (const el of document.querySelectorAll('dialog[open]')) el.close(); for (const set of Object.values(window.sheets_)) set(false); });
    await desk.waitForTimeout(60);
  };
  const openSheet = (title) => desk.evaluate((t) => window.openSheet_(t), title);
  const showNative = (id) => desk.evaluate((i) => document.getElementById(i).showModal(), id);
  await layers('two nested sheets', async () => { await openSheet('outer'); await desk.waitForTimeout(60); await openSheet('inner'); }, ['outer', '']);
  await layers('a suggestion list in a sheet', async () => { await openSheet('outer'); await desk.locator('[data-zodal-tags] input').click(); await desk.keyboard.type('ro'); await desk.getByRole('option').waitFor(); }, ['outer', '']);
  await layers('a native dialog in a sheet', async () => { await openSheet('outer'); await desk.waitForTimeout(60); await showNative('native-in'); }, ['outer', '']);
  await layers('a native dialog over a sheet', async () => { await openSheet('outer'); await desk.waitForTimeout(60); await showNative('native-over'); }, ['outer', '']);
  await layers('a question in a sheet', async () => { await openSheet('outer'); await desk.locator('[data-action=rm] button').click(); }, ['outer', '']);
  await layers('a popover in a sheet, the focus on its button', async () => { await openSheet('outer'); await desk.locator('#pop').click(); }, ['outer', '']);
  const refusal = () => { window.refuse_ = (e) => { if (e.key === 'Escape') e.preventDefault(); }; document.addEventListener('keydown', window.refuse_, true); };
  await layers('a sheet over a dialog that refuses the key', async () => { await desk.evaluate(refusal); await openSheet('outer'); await desk.locator('[data-zodal-tags] input').click(); await desk.keyboard.type('ro'); await desk.getByRole('option').waitFor(); }, ['outer', '']);
  // A layer that is over the sheet and goes at once, before the sheet hears the key, as Radix's tooltips do.
  await layers('a tooltip of the host over the sheet', async () => { await openSheet('outer'); await desk.evaluate(() => { const tip = document.body.appendChild(document.createElement('div')); tip.role = 'tooltip'; tip.textContent = 'tip'; document.addEventListener('keydown', () => tip.remove(), { capture: true, once: true }); }); }, ['outer', '']);
  await layers('a drawer that is always in the page, hidden', async () => { await openSheet('outer'); await desk.evaluate(() => { const drawer = document.body.appendChild(document.createElement('div')); drawer.role = 'dialog'; drawer.style.visibility = 'hidden'; drawer.textContent = 'drawer'; }); }, ['']);
  await desk.evaluate(() => document.removeEventListener('keydown', window.refuse_, true));
  await layers('a message in a popover of its own kind', async () => { await openSheet('outer'); await desk.evaluate(() => { const toast = document.body.appendChild(document.createElement('div')); toast.setAttribute('popover', 'toast'); toast.textContent = 'saved'; toast.showPopover(); }); }, ['']);

  // A sheet in the row that opens it: its clicks and keys are its own, and the page hears them.
  await desk.evaluate(() => { window.clicks_ = 0; document.addEventListener('click', () => { window.clicks_++; }); });
  const inRow = desk.getByRole('dialog', { name: 'in a row' });
  await desk.locator('#row').focus();
  await desk.keyboard.press('Enter');
  await desk.locator('#in-row').click();
  await desk.keyboard.type('a b');
  const typed = await desk.locator('#in-row').inputValue();
  await inRow.getByRole('button', { name: 'Close' }).focus();
  await desk.keyboard.press('Enter');
  await desk.waitForTimeout(60);
  check(typed === 'a b' && (await inRow.count()) === 0 && (await desk.evaluate(() => window.clicks_)) === 2, `a sheet in the row that opens it: typed "${typed}", closed by Enter on Close, ${await desk.evaluate(() => window.clicks_)} clicks heard by the page`);

  await desk.evaluate(() => window.open_('side frame'));
  await desk.frameLocator('iframe').getByRole('dialog').waitFor();
  await desk.waitForTimeout(60);
  await desk.keyboard.press('Escape');
  await desk.waitForTimeout(60);
  check((await desk.frameLocator('iframe').getByRole('dialog').count()) === 0, 'Escape, a sheet in an iframe that has the focus: closed');
} finally {
  await browser?.close();
  rmSync(out, { recursive: true, force: true });
}
process.exit(failures ? 1 : 0);
