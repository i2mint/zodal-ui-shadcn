/** The page of sheet.browser.mjs: a long page with a Sheet over it, whose kind `window.open_(kind)` says (words of it: bottom, side, long, drags, frame, keys, odd). */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { FocusScope } from '@radix-ui/react-focus-scope';
import { IconButton, MenuItem, RowMenu, SelectionBar, Sheet, TagInput } from '../../src/index.js';

const h = React.createElement;
const lines = (n: number, of: string) => Array.from({ length: n }, (_, i) => h('p', { key: i, style: { margin: 0, height: 40 } }, `${of} ${i}`));

function Page() {
  const [kind, setKind] = React.useState('');
  (window as any).open_ = setKind;
  const frame = React.useRef<HTMLIFrameElement>(null);
  const own = React.useCallback((el: HTMLElement | null) => el?.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false }), []);
  const start = React.useCallback((el: HTMLElement | null) => el?.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false }), []);
  const box = { height: 60, margin: 0 };
  return h('div', null, lines(100, 'row'), h(IconButton, { label: 'Filter', icon: 'F', role: 'filter', onPress: () => setKind('bottom keys') }),
    h('iframe', { ref: frame, style: { position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0, display: kind.includes('frame') ? 'block' : 'none' } }),
    h(Sheet, { open: kind !== '', container: kind.includes('frame') ? frame.current!.contentDocument!.body : undefined, title: 'Filters', placement: kind.startsWith('side') ? 'side' : 'bottom', onClose: () => setKind('') },
      h('input', { type: 'range', id: 'range', min: 0, max: 100, defaultValue: 50, style: { width: 200 } }),
      kind.includes('keys') ? [
        h(RowMenu, { key: 'm', label: 'More', children: (close: () => void) => h(MenuItem, { onSelect: close }, 'One') }),
        ...['a', 'b'].map((value) => h('input', { key: value, type: 'radio', name: 'r', id: value, value, defaultChecked: value === 'a' })),
      ] : null,
      kind.includes('odd') ? h('input', { id: 'odd', tabIndex: 1 }) : null,
      kind.includes('drags') ? [
        h('p', { key: 'x', id: 'panx', style: { ...box, touchAction: 'pan-x' } }, 'its own drag'),
        h('p', { key: 'o', id: 'own', ref: own, style: box }, 'refuses the move'),
        h('p', { key: 's', id: 'start', ref: start, style: box }, 'refuses the start'),
        h('input', { key: 't', id: 'text', defaultValue: 'a long text '.repeat(20), style: { width: 200 } }),
      ] : null,
      lines(kind.endsWith('long') ? 60 : 3, 'line')));
}

/** The well-known hook: locks the page in an effect of the kind `use`, and puts back what it found; `linger` ms after, as a dialog that fades out. */
function useLockBodyScroll(use: typeof React.useEffect, on: boolean, linger = 0) {
  use(() => {
    if (!on) return;
    const found = getComputedStyle(document.body).overflow;
    document.body.style.overflow = 'hidden';
    const release = () => { document.body.style.overflow = found; };
    return () => { if (linger) setTimeout(release, linger); else release(); };
  }, [on]);
}

/** A dialog of the host and a sheet, each opened by the other as it closes. */
function Host() {
  const [shown, setShown] = React.useState('');
  (window as any).show_ = setShown;
  useLockBodyScroll(React.useLayoutEffect, shown === 'dialog' || shown === 'dialog that fades', shown === 'dialog that fades' ? 60 : 0);
  useLockBodyScroll(React.useEffect, shown === 'dialog that locks late');
  return h(Sheet, { open: shown === 'sheet', title: 'Host', onClose: () => setShown('') });
}
/** A sheet with a state of its own, opened by `window.openSheet_(title)`, as an app nests them. */
function Own({ title, children }: { title: string; children?: React.ReactNode }) {
  const [isOpen, setOpen] = React.useState(false);
  ((window as any).sheets_ ??= {})[title] = setOpen;
  return h(Sheet, { open: isOpen, title, placement: 'side', onClose: () => setOpen(false) }, children);
}
(window as any).openSheet_ = (title: string) => (window as any).sheets_[title](true);

/** What Escape may be for: a sheet in a sheet, a suggestion list and a native dialog in one, and a native dialog over one. */
function Layers() {
  const [tags, setTags] = React.useState<unknown[]>([]);
  return h(React.Fragment, null,
    h(Own, { title: 'outer' },
      h(TagInput as any, { field: { value: tags, onChange: setTags, name: 'tags', onBlur() {} }, config: { name: 'tags', label: 'Tags', options: [{ label: 'rock', value: 'rock' }] }, context: { mode: 'form' } }),
      h(SelectionBar as any, { count: 3, operations: [{ name: 'rm', label: 'Delete', confirmWithCount: true }], onRun() {} }),
      h('button', { id: 'pop', popoverTarget: 'popped' } as any, 'Pop'), h('div', { id: 'popped', popover: 'auto' } as any, 'popped'),
      h('dialog', { id: 'native-in' }, h('input')), h(Own, { title: 'inner' })),
    h('dialog', { id: 'native-over' }, h('input')));
}
/** A menu on Radix's own focus scope, which gives the focus back a moment after it has gone; its item opens a sheet. */
function RadixMenu() {
  const [isMenu, setMenu] = React.useState(false);
  const [isOpen, setOpen] = React.useState(false);
  return h(React.Fragment, null, h('button', { id: 'radix', onClick: () => setMenu(true) }, 'Menu'),
    isMenu ? h(FocusScope, { trapped: true, role: 'menu' } as any, h('button', { id: 'filter', onClick: () => { setMenu(false); setOpen(true); } }, 'Filter')) : null,
    h(Sheet, { open: isOpen, title: 'from Radix', placement: 'side', onClose: () => setOpen(false) }, h('input')));
}
/** A sheet in the row that opens it, which counts the keys that it takes for its own. */
function Row() {
  const [isOpen, setOpen] = React.useState(false);
  const onKeyDown = (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setOpen(true); } };
  return h('div', { id: 'row', tabIndex: 0, onClick: () => setOpen(true), onKeyDown }, 'row', h(Sheet, { open: isOpen, title: 'in a row', placement: 'side', onClose: () => setOpen(false) }, h('input', { id: 'in-row' })));
}
createRoot(document.getElementById('root')!).render(h(React.Fragment, null, h(Page), h(Host), h(Layers), h(RadixMenu), h(Row)));
