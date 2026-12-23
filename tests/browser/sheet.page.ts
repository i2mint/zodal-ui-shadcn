/** The page of sheet.browser.mjs: a long page with a Sheet over it, one kind for each `#kind` in the address. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Sheet } from '../../src/index.js';

const h = React.createElement;
const lines = (n: number, of: string) => Array.from({ length: n }, (_, i) => h('p', { key: i, style: { margin: 0, height: 40 } }, `${of} ${i}`));

function Page() {
  const [kind, setKind] = React.useState('');
  (window as any).open_ = setKind;
  return h('div', null, lines(100, 'row'),
    h(Sheet, { open: kind !== '', title: 'Filters', placement: kind.startsWith('side') ? 'side' : 'bottom', onClose: () => setKind('') },
      h('input', { type: 'range', id: 'range', min: 0, max: 100, defaultValue: 50, style: { width: 200 } }),
      lines(kind.endsWith('long') ? 60 : 3, 'line')));
}
createRoot(document.getElementById('root')!).render(h(Page));
