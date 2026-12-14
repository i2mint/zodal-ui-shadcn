/**
 * The theme-token contract (i2mint/zodal#165): the renderers colour themselves only through the
 * shadcn/ui theme tokens, so a shadcn or tweakcn theme applies with no mapping, and the README
 * lists every token they read. A palette colour (`text-blue-600`, `bg-amber-100`) or a literal
 * colour in a class or a style fails here. The two sliders keep their own documented custom
 * properties (`--zodal-slider-*`, `--zodal-range-*`), whose literal fallbacks are allowed.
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
const PALETTE = 'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|black|white';
const UTILITY = '(?:bg|text|border|ring|fill|stroke|outline|divide|accent|caret|decoration|placeholder|from|to|via|shadow)';

describe('theme tokens', () => {
  it('no palette colour in a class', () => {
    const palette = new RegExp(`\\b${UTILITY}-(?:${PALETTE})(?:-\\d{2,3})?(?:/\\d+)?\\b`, 'g');
    const found = sources.flatMap(({ file, text }) => [...text.matchAll(palette)].map((m) => `${file}: ${m[0]}`));
    expect(found).toEqual([]);
  });

  it('no literal colour in a style, except as the fallback of a documented --zodal-* property', () => {
    const literal = /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(/g;
    const found = sources.flatMap(({ file, text }) =>
      text.split('\n').flatMap((line, i) => {
        if (/boxShadow/.test(line)) return []; // a shadow is depth, not a theme colour
        const bare = line.replace(/var\(--zodal-[\w-]+,\s*(?:[^()]|\([^()]*\))*\)/g, ''); // fallbacks of documented properties
        return [...bare.matchAll(literal)].map((m) => `${file}:${i + 1}: ${m[0]}`);
      }));
    expect(found).toEqual([]);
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
