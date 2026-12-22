// The shadcn/ui theme for the browser checks: its token names, the Tailwind v4 mapping of tokens to
// utilities, and Tailwind compiled for exactly the classes a page uses. The renderers ship utility
// classes only, so without this a page in a browser check has no layout and no colours.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'tailwindcss';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

/** The shadcn/ui theme tokens. */
export const TOKENS = [
  'background', 'foreground', 'muted', 'muted-foreground', 'accent', 'accent-foreground', 'primary', 'primary-foreground',
  'secondary', 'secondary-foreground', 'destructive', 'destructive-foreground', 'popover', 'popover-foreground',
  'card', 'card-foreground', 'border', 'input', 'ring',
];

/** One value per token, every value distinct. */
export const setOf = (base) => Object.fromEntries(TOKENS.map((t, i) => [t, `rgb(${base}, ${10 + i * 12}, ${250 - i * 11})`]));

const declare = (set) => TOKENS.map((t) => `--${t}: ${set[t]};`).join(' ');
/** The stylesheet to compile: the first set on `:root`, each further one under its class (`{ b: set }`: `:root.b`). */
export const themeOf = (set, more = {}) => `@import "tailwindcss";
@theme inline { ${TOKENS.map((t) => `--color-${t}: var(--${t});`).join(' ')} --radius-sm: calc(var(--radius) - 4px); --radius-md: calc(var(--radius) - 2px); --radius-lg: var(--radius); }
:root { --radius: 0.5rem; ${declare(set)} }
${Object.entries(more).map(([name, values]) => `:root.${name} { ${declare(values)} }`).join('\n')}
@layer base { * { border-color: var(--border); outline-color: var(--ring); } body { background: var(--background); color: var(--foreground); } }`;

/** Tailwind compiled for the given class names (its own stylesheets loaded from node_modules). */
export async function tailwind(theme, candidates) {
  const compiler = await compile(theme, {
    base: here,
    loadStylesheet: async (id, base) => {
      const path = id === 'tailwindcss' ? require.resolve('tailwindcss/index.css') : require.resolve(id, { paths: [base] });
      return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
    },
  });
  return compiler.build(candidates);
}

/** Every class name on a playwright page. */
export const classesOf = (page) => page.evaluate(() => [...new Set([...document.querySelectorAll('[class]')].flatMap((e) => [...e.classList]))]);
