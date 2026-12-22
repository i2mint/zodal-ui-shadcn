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
const COLOUR_PROPS = /\b(color|background|border(?:Top|Right|Bottom|Left|Inline|Block)?(?:Start|End)?|outline|fill|stroke|boxShadow|textShadow|textDecoration|\w+Color|\w+Image)\s*:/g;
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

/** An arbitrary property that takes a colour, in a class (`[color:red]`, `[--tw-ring-color:red]`): not `[border-radius:4px]`. */
const ARBITRARY_PROPERTY = /\[(?:--)?(?:[\w-]*color|background(?:-image)?|fill|stroke|border(?:-(?:top|right|bottom|left|inline|block|start|end))*(?:-image(?:-source)?)?|outline|[\w-]*shadow):(?!transparent\])[^\]\s]+\]/g;
/** An arbitrary property that may hold a colour or something else (`[text-decoration:underline]`, `[--gap:4px]`): its value is read. */
const ARBITRARY_EITHER = /\[(?:text-decoration|--[\w-]+):([^\]\s]+)\]/g;
/** The CSS colour names. */
const CSS_COLOURS = (
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral ' +
  'cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange ' +
  'darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey ' +
  'dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ' +
  'ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink ' +
  'lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine ' +
  'mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose ' +
  'moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff ' +
  'peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue ' +
  'slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen ').trim();
const NAMED = new RegExp(`(?<![a-z-])(?:${CSS_COLOURS.replace(/ /g, '|')})(?![a-z-])`, 'i');
/** A custom property whose name says it holds a colour: pointing it at anything but a theme token is flagged. */
const COLOUR_NAME = /^\[--[\w-]*(?:colou?r|border|background|fill|stroke|outline|shadow|brand)/;

/** The classes of `text` that set a colour by an arbitrary property. */
function arbitraryColours(text: string): string[] {
  const either = [...text.matchAll(ARBITRARY_EITHER)].filter((m) => {
    const tokens = new RegExp(`var\\(--(?:${THEME_TOKENS.join('|')})\\)`, 'g');
    const value = m[1]!.replace(tokens, '').replace(/_/g, ' ');
    const words = value.replace(/var\(--[\w-]+/g, '');
    return NAMED.test(words) || value.match(LITERAL) !== null || (COLOUR_NAME.test(m[0]) && value.includes('var('));
  });
  return [...new Set([...(text.match(ARBITRARY_PROPERTY) ?? []), ...either.map((m) => m[0])])];
}

/** The strings the expression at `text[i]` holds (a template's text and those inside its `${…}`), up to its end: a comma or a closing bracket of its own. */
function stringsAt(text: string, i: number): string[] {
  const out: string[] = [];
  let depth = 0;
  for (; i < text.length; i++) {
    const c = text[i]!;
    if (c === "'" || c === '"') {
      const end = text.indexOf(c, i + 1);
      if (end < 0) break;
      // Not values: what a condition compares with, an index key, a member of a type union.
      const before = text.slice(0, i).trimEnd();
      const after = text.slice(end + 1).trimStart();
      const compared = /[=!]==?$/.test(before) || /^[=!]==?/.test(after);
      const key = /[\w$)\]]\[$/.test(before) && after.startsWith(']');
      const member = /(?<!\|)\|$/.test(before) || /^\|(?!\|)/.test(after);
      if (!compared && !key && !member) out.push(text.slice(i + 1, end));
      i = end;
    } else if (c === '`') {
      let own = '';
      for (i += 1; i < text.length && text[i] !== '`'; i++) {
        if (text[i] === '$' && text[i + 1] === '{') {
          out.push(...stringsAt(text, i + 2));
          for (let open = 1, j = i + 2; ; j++) {
            if (j >= text.length) return out;
            if (text[j] === '{') open += 1;
            else if (text[j] === '}' && --open === 0) { i = j; break; }
          }
        } else own += text[i];
      }
      out.push(own);
    } else if ('([{'.includes(c)) depth += 1;
    else if (')]}'.includes(c)) { if (depth-- === 0) break; }
    else if ((c === ',' || c === ';') && depth === 0) break;
  }
  return out;
}

/** `prop: word` for each word in a colour property's value (any branch of it) that is no token, keyword or depth. */
function strayWords(text: string): string[] {
  const tokens = new RegExp(`var\\(--(?:${THEME_TOKENS.join('|')})\\)`, 'g');
  return [...text.matchAll(COLOUR_PROPS)].flatMap((m) =>
    stringsAt(text, m.index + m[0].length).flatMap((value) =>
      (value.replace(DEPTH, '').replace(tokens, '').match(/[a-z]+/gi) ?? []).filter((w) => !KEYWORDS.has(w.toLowerCase())).map((w) => `${m[1]}: ${w}`)));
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

  it('no arbitrary colour property in a class (`[color:red]`)', () => {
    const found = sources.flatMap(({ file, text }) => arbitraryColours(text).map((c) => `${file}: ${c}`));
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
    // A shadow may be black or white (depth); any other colour in it is a word left over.
    const found = sources.flatMap(({ file, text }) => strayWords(withoutDocumented(text)).map((w) => `${file}: ${w}`));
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

  it('the guard reads every branch of a value, and arbitrary properties', () => {
    expect(strayWords("{ color: ok ? 'red' : 'inherit' }")).toEqual(['color: red']);
    expect(strayWords("{ border: `1px solid ${ok ? 'red' : 'var(--ring)'}`, fill: x }")).toEqual(['border: red']);
    expect(strayWords("{ background: pick({ a: 'blue' }, `teal`), name: 'red' }")).toEqual(['background: blue', 'background: teal']);
    expect(strayWords("{ color: kind === 'error' ? 'var(--destructive)' : undefined }")).toEqual([]);
    expect(strayWords('interface X { color: string; name: "red" }')).toEqual([]);
    for (const c of ['[color:red]', '[background-color:blue]', 'hover:[--tw-ring-color:red]', '[box-shadow:0_0_red]', '[border-top:1px_solid_red]']) expect(c.match(ARBITRARY_PROPERTY), c).not.toBeNull();
    for (const c of ['[touch-action:none]', '[key: string]', '[mask:none]', '[-webkit-tap-highlight-color:transparent]']) expect(c.match(ARBITRARY_PROPERTY), c).toBeNull();
    for (const c of ['[border-radius:4px]', '[border-width:1px]', '[border-collapse:collapse]', '[text-decoration:underline]', '[--gap:4px]', '[--x:var(--ring)]', '[--w:calc(100%-2px)]']) expect(arbitraryColours(c), c).toEqual([]);
    for (const c of ['[text-decoration:underline_red]', '[--brand:#fff]', '[--brand:rebeccapurple_1px_red]', '[--c:oklch(0.5_0.1_20)]', '[border-inline-start:1px_solid_red]']) expect(arbitraryColours(c), c).toEqual([c]);
    for (const c of ['[border-image:linear-gradient(red,blue)_1]', '[border-image-source:linear-gradient(red,blue)]', '[--border-strong:hotpink]', '[--border-strong:var(--color-red-500)]', '[--border-strong:var(--brand)]', '[--brand:rebeccapurple]', '[--x:var(--color-red-500,#f00)]', '[--x:darkred]', '[text-decoration:underline_hotpink]']) expect(arbitraryColours(c), c).toEqual([c]);
    for (const c of ['[--gap:var(--spacing)]', '[--border-width:1px]', '[--border-strong:var(--ring)]']) expect(arbitraryColours(c), c).toEqual([]);
    expect(strayWords("{ color: palette['danger'] }")).toEqual([]);
    expect(strayWords("{ color: 'error' === kind ? 'red' : 'inherit' }")).toEqual(['color: red']);
    expect(strayWords("{ color: ['red'] }")).toEqual(['color: red']);
    expect(strayWords("interface X { color: 'danger' | 'warning' }")).toEqual([]);
    expect(strayWords("{ color: x || 'red' }")).toEqual(['color: red']);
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
