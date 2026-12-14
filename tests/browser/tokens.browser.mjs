// Browser check for the theme-token contract (i2mint/zodal#165): in headless Chromium, render the
// collection screens (tokens.page.ts) with Tailwind compiled for exactly the classes on the page
// and the shadcn mapping of tokens to colours, under two token sets in turn. Every colour an
// element shows (text, background, border, checkbox accent) must change with the set: a colour
// that stays the same under both comes from somewhere else (a palette class, a literal). Opaque
// colours must also be one of the set's own values.
//
// Run: pnpm test:browser (needs a Chromium for playwright-core: `npx playwright-core install
// chromium` once). Not part of `pnpm test`, so CI does not need a browser.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
    if (parseFloat(cs.borderTopWidth) > 0) props.push(['border-color', cs.borderTopColor]);
    if (el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'radio')) props.push(['accent-color', cs.accentColor]);
    for (const [prop, value] of props) if (shown(value)) out.push([pathOf(el), prop, value]);
  }
  return out;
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
  await page.setContent('<!doctype html><html><head></head><body><div id="root"></div></body></html>');
  await page.addScriptTag({ content: script });
  const classes = await page.evaluate(() => [...new Set([...document.querySelectorAll('[class]')].flatMap((e) => [...e.classList]))]);
  await page.addStyleTag({ content: await tailwind(classes) });

  const under = async (set) => {
    await page.evaluate((s) => document.documentElement.classList.toggle('b', s === 'b'), set);
    return page.evaluate(readColours);
  };
  const a = await under('a');
  const b = await under('b');
  check(a.length > 40, `the screens show colours (${a.length} element colours read)`);
  check(a.length === b.length, 'the same elements are coloured under both sets');

  const values = (set) => new Set(Object.values(set).map((v) => v.replace(/\s+/g, ' ')));
  const opaque = (v) => /^rgb\(/.test(v);
  const fixed = [];
  const foreign = [];
  a.forEach(([where, prop, value], i) => {
    const other = b[i];
    if (!other || other[0] !== where || other[1] !== prop) return;
    if (other[2] === value) fixed.push(`${where} ${prop} ${value}`);
    if (opaque(value) && !values(SETS.a).has(value)) foreign.push(`${where} ${prop} ${value} (set a)`);
    if (opaque(other[2]) && !values(SETS.b).has(other[2])) foreign.push(`${where} ${prop} ${other[2]} (set b)`);
  });
  check(fixed.length === 0, `every colour follows the token set${fixed.length ? `; not these:\n  ${fixed.slice(0, 20).join('\n  ')}` : ''}`);
  check(foreign.length === 0, `every opaque colour is one of the set's tokens${foreign.length ? `; not these:\n  ${foreign.slice(0, 20).join('\n  ')}` : ''}`);
} finally {
  await browser?.close();
  rmSync(out, { recursive: true, force: true });
}

if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log('theme tokens: all checks passed');
