/**
 * The theme-token contract (i2mint/zodal#165): the renderers colour themselves only through the
 * shadcn/ui theme tokens, so a shadcn or tweakcn theme applies with no mapping, and the README
 * lists every token they read. A palette colour (`text-blue-600`, `bg-amber-100`) or a literal
 * colour in a class or a style fails here. The two sliders keep their own documented custom
 * properties (DOCUMENTED below), whose fallbacks may hold a literal.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith('.ts') ? [path.join(dir, e.name)] : []));
/** The code of a file without its comments (an issue number `#112` is not a colour). */
const code = (file: string) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const sources = files(path.join(root, 'src')).map((f) => ({ file: path.relative(root, f), text: code(f) }));

/** The shadcn/ui theme tokens (CSS variables `--<name>`), longest first so a match is whole. */
export const THEME_TOKENS = [
  'muted-foreground', 'accent-foreground', 'primary-foreground', 'secondary-foreground', 'destructive-foreground',
  'popover-foreground', 'card-foreground', 'background', 'foreground', 'muted', 'accent', 'primary', 'secondary',
  'destructive', 'popover', 'card', 'border', 'input', 'ring',
];
/** Tailwind's palettes (v4.3 added mauve, olive, mist and taupe) and its named colours. */
const PALETTE = 'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe|black|white';
/** The utilities that take a colour, the one-sided borders and the inset ones included. */
const UTILITY = '(?:bg|text|border(?:-[xytrblse])?|ring(?:-offset)?|inset-ring|inset-shadow|fill|stroke|outline|divide|accent|caret|decoration|placeholder|from|to|via|shadow)';
/** The custom properties the sliders read before the tokens (documented in the README). */
const DOCUMENTED = [
  'slider-ghost-ring', 'slider-ghost-outline', 'slider-ghost-fill',
  'range-fill', 'range-track', 'range-thumb', 'range-thumb-border', 'range-tick',
];
/** A colour written out: hex, or a CSS colour function. */
const LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color|color-mix)\(/g;
/** Style properties that take a colour (any `…Color` or `…Image` too), and the words their values may hold besides tokens. */
const COLOUR_PROPS = /\b(color|background|border(?:Top|Right|Bottom|Left|Inline|Block)?(?:Start|End)?|outline|fill|stroke|boxShadow|textShadow|textDecoration|\w+Color|\w+Image)\s*:\s*(['"`])(.*?)\2/g;
/** A `boxShadow:` value up to the first comma outside quotes (a ternary of two shadows included). */
const SHADOW = /boxShadow\s*:(?:[^,'"`]|'[^']*'|"[^"]*"|`[^`]*`)*/g;
/** Black or white, any alpha: depth in a shadow, not a theme colour. */
const DEPTH = /rgba?\(\s*(?:0[\s,]+0[\s,]+0|255[\s,]+255[\s,]+255)\b[^)]*\)|#(?:000|fff)[0-9a-f]?\b|#(?:000000|ffffff)(?:[0-9a-f]{2})?\b/gi;
const KEYWORDS = new Set(['transparent', 'currentcolor', 'inherit', 'initial', 'unset', 'none', 'solid', 'dashed', 'dotted', 'double', 'px', 'em', 'rem', 'underline', 'overline', 'auto', 'inset', 'url', 'line', 'through', 'wavy']);

/** `text` without each `var(--zodal-<documented>, …)`, its fallback included (parentheses balanced). */
function withoutDocumented(text: string): string {
  let out = '';
  let i = 0;
  const start = /var\(--zodal-([\w-]+)\s*,/g;
  for (let m = start.exec(text); m; m = start.exec(text)) {
    if (!DOCUMENTED.includes(m[1]!)) continue;
    let depth = 1;
    let j = m.index + 4;
    while (j < text.length && depth > 0 && text[j + 1] !== '\n') {
      j += 1;
      if (text[j] === '(') depth += 1;
      else if (text[j] === ')') depth -= 1;
    }
    if (depth > 0) continue; // unclosed on its line: leave it to be checked
    out += text.slice(i, m.index);
    i = j + 1;
    start.lastIndex = i;
  }
  return out + text.slice(i);
}

describe('theme tokens', () => {
  it('no palette colour in a class', () => {
    const palette = new RegExp(`\\b${UTILITY}-(?:${PALETTE})(?:-\\d{2,3})?(?:/\\d+)?\\b`, 'g');
    const found = sources.flatMap(({ file, text }) => [...text.matchAll(palette)].map((m) => `${file}: ${m[0]}`));
    expect(found).toEqual([]);
  });

  it('no arbitrary colour in a class (`text-[red]`, `bg-[#fff]`)', () => {
    // An arbitrary value is a length, a calc or a token; anything else may be a colour.
    const arbitrary = new RegExp(`\\b${UTILITY}-\\[(?!\\.?\\d[\\d.]*[a-z%]*\\]|calc\\(|var\\(--(?:${THEME_TOKENS.join('|')})\\)\\])[^\\]]*\\]`, 'g');
    const found = sources.flatMap(({ file, text }) => [...text.matchAll(arbitrary)].map((m) => `${file}: ${m[0]}`));
    expect(found).toEqual([]);
  });

  it('no custom-property shorthand in a class (`bg-(--brand)`): name a token', () => {
    const shorthand = new RegExp(`\\b${UTILITY}-\\((?:[\\w-]+:)?--`, 'g');
    const found = sources.flatMap(({ file, text }) => [...text.matchAll(shorthand)].map((m) => `${file}: ${m[0]}`));
    expect(found).toEqual([]);
  });

  it('no literal colour in code, except in the fallback of a documented --zodal-* property', () => {
    const found = sources.flatMap(({ file, text }) =>
      withoutDocumented(text).split('\n').flatMap((line, i) => {
        // A shadow is depth, not a theme colour: only its own value is skipped.
        const bare = line.replace(SHADOW, (shadow) => shadow.replace(DEPTH, ''));
        return [...bare.matchAll(LITERAL)].map((m) => `${file}: ${m[0]} in ${line.trim().slice(0, 80)}`);
      }));
    expect(found).toEqual([]);
  });

  it('no named colour in a style (`color: \'red\'`)', () => {
    const tokens = new RegExp(`var\\(--(?:${THEME_TOKENS.join('|')})\\)`, 'g');
    const found = sources.flatMap(({ file, text }) =>
      [...withoutDocumented(text).matchAll(COLOUR_PROPS)].flatMap((m) => {
        // A shadow may be black or white (depth); any other colour in it is a word left over.
        const words = m[3]!.replace(DEPTH, '').replace(tokens, '').replace(/\$\{[^}]*\}/g, '').match(/[a-z]+/gi) ?? [];
        return words.filter((w) => !KEYWORDS.has(w.toLowerCase())).map((w) => `${file}: ${m[1]}: ${w}`);
      }));
    expect(found).toEqual([]);
  });

  it('the guard catches what it is for', () => {
    const palette = new RegExp(`\\b${UTILITY}-(?:${PALETTE})(?:-\\d{2,3})?(?:/\\d+)?\\b`);
    for (const c of ['text-mauve-500', 'bg-taupe-200', 'border-t-red-500', 'border-x-gray-200', 'ring-offset-white', 'bg-red-500/50']) {
      expect(palette.test(c), c).toBe(true);
    }
    expect(withoutDocumented("x: 'var(--zodal-range-fill, var(--primary, #2563eb))'")).toBe("x: ''");
    expect(withoutDocumented("x: 'var(--zodal-new, #f00)'").match(LITERAL)).not.toBeNull();
    for (const c of ['oklab(', 'lab(', 'lch(', 'hwb(', 'color(', 'color-mix(']) expect(` ${c}1 2 3)`.match(LITERAL), c).not.toBeNull();
    expect([..."{ color: 'red' }".matchAll(COLOUR_PROPS)].length).toBe(1);
    const bare = (line: string) => line.replace(SHADOW, (shadow) => shadow.replace(DEPTH, ''));
    expect(bare("{ boxShadow: ok ? 'none' : '0 1px rgba(0,0,0,.3)', color: '#f00' }").match(LITERAL)).toEqual(['#f00']);
    expect(bare("{ boxShadow: '0 0 0 2px #2563eb' }").match(LITERAL)).toEqual(['#2563eb']);
    for (const blue of ['#0000ff', '#000080', '#fff000', '#0001ab']) expect(bare(`{ boxShadow: '0 0 0 2px ${blue}' }`).match(LITERAL), blue).not.toBeNull();
    for (const depth of ['#000', '#0008', '#ffffff', '#00000080']) expect(bare(`{ boxShadow: '0 1px ${depth}' }`).match(LITERAL), depth).toBeNull();
    expect([..."{ boxShadow: '0 0 0 2px red' }".matchAll(COLOUR_PROPS)].map((m) => m[1])).toEqual(['boxShadow']);
    expect(new RegExp(`\\b${UTILITY}-\\((?:[\\w-]+:)?--`).test('bg-(color:--brand)')).toBe(true);
    expect(new RegExp(`\\b${UTILITY}-\\[(?!\\.?\\d[\\d.]*[a-z%]*\\])`).test('text-[.8rem]')).toBe(false);
    expect(withoutDocumented("x: 'var(--zodal-range-fill, \n#f00").match(LITERAL)).toEqual(['#f00']);
    const props = (line: string) => [...line.matchAll(COLOUR_PROPS)].map((m) => m[1]);
    expect(props("{ backgroundImage: 'linear-gradient(red, blue)', borderInlineStartColor: 'red', textDecoration: 'underline red' }"))
      .toEqual(['backgroundImage', 'borderInlineStartColor', 'textDecoration']);
    expect(new RegExp(`\\b${UTILITY}-\\[(?!\\.?\\d[\\d.]*[a-z%]*\\])`).test('shadow-[0_0_0_2px_red]')).toBe(true);
  });

  it('the README lists every token the classes read', () => {
    const used = new Set<string>();
    const token = new RegExp(`\\b${UTILITY}-(${THEME_TOKENS.join('|')})\\b`, 'g');
    for (const { text } of sources) for (const m of text.matchAll(token)) used.add(m[1]!);
    const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
    const section = readme.slice(readme.indexOf('## Theme tokens'));
    expect(section.length).toBeGreaterThan(0);
    const missing = [...used].filter((t) => !section.includes(`\`--${t}\``));
    expect(missing).toEqual([]);
  });
});
