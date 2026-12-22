// Browser check for the theme-token contract (i2mint/zodal#165): in headless Chromium, render the
// collection screens (tokens.page.ts) with Tailwind compiled for exactly the classes on the page
// and the shadcn mapping of tokens to colours, under two token sets in turn: at rest, with :hover
// and :focus-visible forced on whatever styles them, with the field history open (and showing an
// error), with a row's menu open and with each slider's thumb held. Every colour an element shows
// (text, background, each side's border, outline, ring or coloured shadow, checkbox accent) must
// change with the set: a colour that stays the same under both comes from somewhere else (a palette
// class, a literal). Opaque colours must also be one of the set's own values. Every token the source
// reads (in a class, variants such as hover: included, or an inline `var(--token)`) must be shown
// somewhere on the page, and every class on the page must compile to a rule (a class naming a token
// Tailwind does not know compiles to nothing, and the element would inherit a token colour and pass).
//
// Run: pnpm test:browser (needs a Chromium for playwright-core: `npx playwright-core install
// chromium` once). Not part of `pnpm test`, so CI does not need a browser.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'tsup';
import { compile } from 'tailwindcss';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const out = mkdtempSync(join(tmpdir(), 'zodal-tokens-'));
let browser;
let failures = 0;
const check = (ok, message) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures += 1;
};

/** The shadcn/ui theme tokens, and two sets of values for them (every value distinct). */
const TOKENS = [
  'background', 'foreground', 'muted', 'muted-foreground', 'accent', 'accent-foreground', 'primary', 'primary-foreground',
  'secondary', 'secondary-foreground', 'destructive', 'destructive-foreground', 'popover', 'popover-foreground',
  'card', 'card-foreground', 'border', 'input', 'ring',
];
const setOf = (base) => Object.fromEntries(TOKENS.map((t, i) => [t, `rgb(${base}, ${10 + i * 12}, ${250 - i * 11})`]));
const SETS = { a: setOf(20), b: setOf(200) };
const declare = (set) => TOKENS.map((t) => `--${t}: ${set[t]};`).join(' ');
// The shadcn (Tailwind v4) mapping: utilities read the tokens; borders take --border by default.
const THEME = `@import "tailwindcss";
@theme inline { ${TOKENS.map((t) => `--color-${t}: var(--${t});`).join(' ')} --radius-sm: calc(var(--radius) - 4px); --radius-md: calc(var(--radius) - 2px); --radius-lg: var(--radius); }
:root { --radius: 0.5rem; ${declare(SETS.a)} }
:root.b { ${declare(SETS.b)} }
@layer base { * { border-color: var(--border); outline-color: var(--ring); } body { background: var(--background); color: var(--foreground); } }`;

/** Tailwind compiled for the given class names (its own stylesheets loaded from node_modules). */
async function tailwind(candidates) {
  const compiler = await compile(THEME, {
    base: here,
    loadStylesheet: async (id, base) => {
      const path = id === 'tailwindcss' ? require.resolve('tailwindcss/index.css') : require.resolve(id, { paths: [base] });
      return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
    },
  });
  return compiler.build(candidates);
}

/** Every element's shown colours: [selector path, property, value], transparent ones left out. */
const readColours = () => {
  const out = [];
  const pathOf = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      parts.unshift(`${e.tagName.toLowerCase()}${e.getAttribute('data-role') ? `[${e.getAttribute('data-role')}]` : ''}:nth-child(${[...(e.parentElement?.children ?? [])].indexOf(e) + 1})`);
    }
    return parts.join('>');
  };
  for (const el of document.querySelectorAll('body *')) {
    if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const shown = (v) => v && v !== 'rgba(0, 0, 0, 0)' && v !== 'transparent';
    const props = [['background-color', cs.backgroundColor]];
    if (el.textContent?.trim() || el.tagName === 'INPUT' || el.tagName === 'svg') props.push(['color', cs.color]);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (parseFloat(cs[`border${side}Width`]) > 0) props.push([`border-${side.toLowerCase()}-color`, cs[`border${side}Color`]]);
    }
    if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) props.push(['outline-color', cs.outlineColor]);
    // A ring is a shadow; black and white ones are depth, not a theme colour.
    (cs.boxShadow.match(/[a-z]+\([^)]*\)/g) ?? []).filter((c) => !/^rgba?\((0, 0, 0|255, 255, 255)\b/.test(c)).forEach((c, i) => props.push([`box-shadow ${i}`, c]));
    if (el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'radio')) props.push(['accent-color', cs.accentColor]);
    for (const [prop, value] of props) if (shown(value)) out.push([pathOf(el), prop, value]);
  }
  return out;
};

/** The tokens the source reads: in its classes, whatever the variant, and in inline styles (comments left out). */
const usedTokens = () => {
  const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));
  const names = [...TOKENS].sort((x, y) => y.length - x.length).join('|');
  const utility = new RegExp(`(?<![\\w/-])(?:bg|text|border(?:-[xytrblse])?|ring|fill|stroke|outline|divide|accent|caret|decoration|placeholder)-(${names})(?![\\w-])|var\\(--(${names})\\)`, 'g');
  const used = new Set(['border']); // shadcn's base layer gives every border --border
  for (const f of files(join(here, '..', '..', 'src'))) {
    const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
    for (const m of code.matchAll(utility)) used.add(m[1] ?? m[2]);
  }
  return used;
};

/** Class names on the page no rule of the page's stylesheets selects. */
const uncompiled = () => {
  const selectors = [];
  const walk = (rules) => {
    for (const r of rules) {
      if (r.selectorText) selectors.push(r.selectorText);
      if (r.cssRules) walk(r.cssRules);
    }
  };
  for (const sheet of document.styleSheets) walk(sheet.cssRules);
  const all = selectors.join('\n');
  const classes = [...new Set([...document.querySelectorAll('[class]')].flatMap((e) => [...e.classList]))];
  // The whole class: `.text-primar` inside `.text-primary` is not a rule for `text-primar`.
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return classes.filter((c) => !new RegExp(`\\.${escape(CSS.escape(c))}(?![\\w-]|\\\\)`).test(all));
};

try {
  await build({
    entry: { page: join(here, 'tokens.page.ts') },
    outDir: out,
    format: ['iife'],
    platform: 'browser',
    noExternal: [/.*/],
    env: { NODE_ENV: 'production' },
    silent: true,
    config: false,
    dts: false,
  });
  const script = readFileSync(join(out, 'page.global.js'), 'utf8');

  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => check(false, `the page threw: ${error.message}`));
  await page.setContent('<!doctype html><html><head></head><body><div id="root"></div></body></html>');
  await page.addScriptTag({ content: script });
  // A colour read mid-transition is neither the one before nor the one after.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  /**
   * Force pseudo-classes on every element with a class for them (a scrim over it does not matter).
   * Resolves with how many, and their release (by the same node ids: asking again makes new ones).
   */
  const force = async (forcedPseudoClasses) => {
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[class*="hover:"], [class*="focus:"], [class*="focus-visible:"]' });
    const set = (classes) => Promise.all(nodeIds.map((nodeId) => cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: classes })));
    await set(forcedPseudoClasses);
    return { n: nodeIds.length, release: () => set([]) };
  };

  const compiled = new Set();
  /** Compile the classes on the page that no earlier state had. */
  const style = async () => {
    const classes = await page.evaluate(() => [...new Set([...document.querySelectorAll('[class]')].flatMap((e) => [...e.classList]))]);
    if (classes.every((c) => compiled.has(c))) return;
    classes.forEach((c) => compiled.add(c));
    await page.evaluate((css) => {
      const el = document.querySelector('style[data-tokens]') ?? document.head.appendChild(document.createElement('style'));
      el.setAttribute('data-tokens', '');
      el.textContent = css;
    }, await tailwind([...compiled]));
  };
  const under = async (set) => {
    await page.evaluate((s) => document.documentElement.classList.toggle('b', s === 'b'), set);
    return page.evaluate(readColours);
  };
  const tokenOf = new Map(Object.entries(SETS.a).map(([t, v]) => [v, t]));
  const shown = new Set();
  const values = (set) => new Set(Object.values(set).map((v) => v.replace(/\s+/g, ' ')));
  const opaque = (v) => /^rgb\(/.test(v);
  // Classes that are markers for this package's own CSS or for tests, not Tailwind utilities.
  const MARKERS = new Set(['zodal-press']);

  /** The checks on the page as it is now; resolves with the colours read under set a. */
  const verify = async (state, atLeast = 1) => {
    await style();
    const a = await under('a');
    const b = await under('b');
    await under('a');
    const fixed = [];
    const foreign = [];
    a.forEach(([where, prop, value], i) => {
      const token = tokenOf.get(value);
      if (token) shown.add(token);
      const other = b[i];
      if (!other || other[0] !== where || other[1] !== prop) return;
      if (other[2] === value) fixed.push(`${where} ${prop} ${value}`);
      if (opaque(value) && !values(SETS.a).has(value)) foreign.push(`${where} ${prop} ${value} (set a)`);
      if (opaque(other[2]) && !values(SETS.b).has(other[2])) foreign.push(`${where} ${prop} ${other[2]} (set b)`);
    });
    const unknown = (await page.evaluate(uncompiled)).filter((c) => !MARKERS.has(c));
    const list = (items, sep = '\n  ') => (items.length ? `; not these:${sep}${items.slice(0, 20).join(sep)}` : '');
    check(a.length >= atLeast && a.length === b.length, `${state}: shows colours, the same elements under both sets (${a.length} and ${b.length} read)`);
    check(unknown.length === 0, `${state}: every class on the page compiles${list(unknown, ' ')}`);
    check(fixed.length === 0, `${state}: every colour follows the token set${list(fixed)}`);
    check(foreign.length === 0, `${state}: every opaque colour is one of the set's tokens${list(foreign)}`);
    return a;
  };
  /** The page at rest, hovered and focused: a forced state must change some colour, or it was not forced. */
  const verifyStates = async (scene, atLeast) => {
    const rest = await verify(`${scene}, at rest`, atLeast);
    const seen = (colours) => JSON.stringify(colours);
    for (const [state, pseudo] of [['hovered', ['hover']], ['focused', ['focus', 'focus-visible']]]) {
      const { n, release } = await force(pseudo);
      const now = await verify(`${scene}, ${state}`, atLeast);
      check(n > 0 && seen(now) !== seen(rest), `${scene}, ${state}: ${n} elements forced, and it shows`);
      await release();
    }
    check(seen(await page.evaluate(readColours)) === seen(rest), `${scene}: nothing stays forced`);
  };
  /** Hold a slider's thumb away from where it was, so its ghost shows, while `read` runs. */
  const held = async (locator, ghost, read) => {
    const box = await locator.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 4 });
    await page.locator(ghost).waitFor({ state: 'attached' });
    await read();
    await page.mouse.up();
  };

  // The tag field's suggestions (the pop-up surface) are open.
  await page.getByRole('combobox').first().fill('a');
  await page.getByRole('option').first().waitFor();
  await verifyStates('screens', 40);

  await page.evaluate(() => globalThis.__scene('fields'));
  await style(); // laid out before anything is pressed
  await held(page.locator('input[type=range]').first(), '[data-slot="slider-ghost-thumb"]', () => verify('slider held'));
  await held(page.locator('#range [role=slider]').first(), '#range [data-slot="range-ghost-thumb"]', () => verify('range slider held'));
  await page.getByRole('button', { name: 'Notes history' }).click();
  await page.locator('[role=row], [role=gridcell]').first().waitFor();
  await verifyStates('fields, history open', 40);
  await page.getByRole('gridcell').first().click();
  await page.locator('[data-role="history-error"]').waitFor();
  await verify('fields, a history failure');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'More for Synth' }).click();
  await page.getByRole('menu').waitFor();
  await verifyStates('fields, row menu open', 40);

  const unshown = [...usedTokens()].filter((t) => !shown.has(t));
  check(unshown.length === 0, `every token the source reads is shown (${shown.size} shown)${unshown.length ? `; not these: ${unshown.join(' ')}` : ''}`);
} finally {
  await browser?.close();
  rmSync(out, { recursive: true, force: true });
}

if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log('theme tokens: all checks passed');
