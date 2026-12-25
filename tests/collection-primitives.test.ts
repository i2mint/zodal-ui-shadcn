import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IconButton, OperationBar, SelectionBar, Sheet, TagInput, splitOperations } from '../src/index.js';
import { ConfirmButton } from '../src/renderers/confirm-button.js';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const h = React.createElement;
let root: Root | undefined;
let container: HTMLElement | undefined;
afterEach(() => { act(() => root?.unmount()); container?.remove(); root = undefined; });
function mount(el: React.ReactElement): HTMLElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
  return container;
}
const click = (el: Element | null) => act(() => { el!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const ops = [
  { name: 'a', label: 'Alpha', icon: 'a' }, { name: 'b', label: 'Beta', icon: 'b' },
  { name: 'c', label: 'Gamma', icon: 'c' }, { name: 'd', label: 'Delta', icon: 'd' },
  { name: 'rm', label: 'Delete', icon: 'x', variant: 'destructive' as const, placement: 'bar' as const },
];
const icons = (n: string) => h('i', null, n);
beforeEach(() => { document.body.innerHTML = ''; });

describe('IconButton', () => {
  it('is named by aria-label, shows a tooltip on focus and hides it on Escape', () => {
    const c = mount(h(IconButton, { label: 'Filter', icon: h('i'), onPress: () => {} }));
    const b = c.querySelector('button')!;
    expect(b.getAttribute('aria-label')).toBe('Filter');
    act(() => { b.focus(); });
    expect(c.querySelector('[role=tooltip]')?.textContent).toBe('Filter');
    act(() => { b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(c.querySelector('[role=tooltip]')).toBeNull();
  });
  it('showLabel draws the text and no tooltip', () => {
    const c = mount(h(IconButton, { label: 'Filter', icon: h('i'), onPress: () => {}, showLabel: true }));
    expect(c.querySelector('button')!.textContent).toContain('Filter');
  });
  it('requires a label (type-level)', () => {
    // @ts-expect-error label is required
    const bad = () => h(IconButton, { icon: h('i'), onPress: () => {} });
    expect(typeof bad).toBe('function');
  });
});

describe('OperationBar', () => {
  it('splits by placement, then fills the bar up to max', () => {
    const { bar, menu } = splitOperations(ops, 3);
    expect(bar.map((o) => o.name)).toEqual(['a', 'b', 'rm']);
    expect(menu.map((o) => o.name)).toEqual(['c', 'd']);
    expect(splitOperations([{ name: 'x', label: 'X', placement: 'menu' }], 3).menu).toHaveLength(1);
  });
  it('draws icon buttons named by label; destructive keeps its visible label; the rest are in "more"', () => {
    const run: string[] = [];
    const c = mount(h(OperationBar, { operations: ops, icons, onRun: (o) => { run.push(o.name); } }));
    expect(c.querySelector('[data-role=operation][aria-label=Alpha]')).not.toBeNull();
    const rm = c.querySelector('[aria-label=Delete]')!;
    expect(rm.textContent).toContain('Delete');
    click(c.querySelector('[data-role=more]'));
    const items = Array.from(document.querySelectorAll('[role=menuitem]')).map((e) => e.textContent);
    expect(items).toEqual(['Gamma', 'Delta']);
    click(document.querySelector('[role=menuitem][data-operation=c]'));
    expect(run).toEqual(['c']);
  });
  it('the "more" menu is outside the bar (nothing clips it), puts what deletes last, and shows a run pending', async () => {
    let finish!: () => void;
    const c = mount(h(OperationBar, {
      operations: [{ name: 'rm', label: 'Delete', variant: 'destructive', placement: 'menu' }, { name: 'x', label: 'Export', placement: 'menu' }],
      onRun: () => new Promise<void>((r) => { finish = r; }),
    }));
    const more = c.querySelector('[data-role=more]')!;
    click(more);
    expect(c.querySelector('[role=menu]')).toBeNull();
    expect(Array.from(document.querySelectorAll('[role=menuitem]')).map((e) => e.textContent)).toEqual(['Export', 'Delete']);
    expect(document.activeElement?.textContent).toBe('Export');
    click(document.activeElement);
    expect(document.querySelector('[role=menu]')).toBeNull();
    expect(more.hasAttribute('data-pending')).toBe(true);
    await act(async () => { finish(); });
    expect(more.hasAttribute('data-pending')).toBe(false);
  });
  it('without an icon resolver every operation is drawn as its label (today\'s look)', () => {
    const c = mount(h(OperationBar, { operations: ops.slice(0, 2), onRun: () => {} }));
    expect(c.querySelector('[data-role=operation]')!.textContent).toBe('Alpha');
    expect(c.querySelector('[aria-label=Alpha]')).toBeNull();
  });
});

describe('SelectionBar', () => {
  it('shows the count, closes, and puts select-all variants in the menu', () => {
    let closed = 0; const picked: string[] = [];
    const c = mount(h(SelectionBar, { count: 3, operations: ops.slice(0, 1), icons, onRun: () => {}, onClose: () => { closed++; }, selectAll: [{ name: 'all', label: 'Select all 40' }], onSelectAll: (n) => { picked.push(n); } }));
    expect(c.querySelector('[data-role=count]')!.textContent).toBe('3 selected');
    click(c.querySelector('[data-role=close]'));
    expect(closed).toBe(1);
    click(c.querySelector('[data-role=more]'));
    click(document.querySelector('[role=menuitem]'));
    expect(picked).toEqual(['all']);
  });
  it('renders nothing at zero', () => {
    expect(mount(h(SelectionBar, { count: 0, operations: [], onRun: () => {}, onClose: () => {} })).innerHTML).toBe('');
  });
});

describe('Sheet', () => {
  it('closes on Escape, scrim tap and a downward swipe; mounts on body; is a dialog named by its title', () => {
    let closed = 0;
    mount(h(Sheet, { open: true, title: 'Filters', placement: 'bottom', onClose: () => { closed++; } }, h('p', null, 'body')));
    const d = document.body.querySelector('[role=dialog]')!;
    expect(d.parentElement!.parentElement).toBe(document.body);
    expect(document.getElementById(d.getAttribute('aria-labelledby')!)!.textContent).toBe('Filters');
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    click(document.body.querySelector('[data-role=scrim]'));
    const g = document.body.querySelector('[data-role=grabber]')!;
    const touch = (type: string, y: number) => { const e = new Event(type, { bubbles: true }) as any; e.touches = [{ clientY: y }]; e.changedTouches = [{ clientY: y }]; return e; };
    act(() => { g.dispatchEvent(touch('touchstart', 100)); g.dispatchEvent(touch('touchend', 200)); });
    expect(closed).toBe(3);
    expect(d.querySelector('[data-role=body]')!.className).toContain('overflow-y-auto');
  });
  it('holds the page while it is open, and gives its styles back, also with two open (#75)', () => {
    const html = document.documentElement;
    html.style.overflow = 'clip';
    const sheets = (first: boolean, second: boolean) => h('div', null,
      h(Sheet, { open: first, title: 'A', onClose: () => {} }), h(Sheet, { open: second, title: 'B', onClose: () => {} }));
    mount(sheets(true, true));
    expect(html.style.overflow).toBe('hidden');
    act(() => root!.render(sheets(false, true)));
    expect(html.style.overflow).toBe('hidden');
    act(() => root!.render(sheets(false, false)));
    expect(html.style.overflow).toBe('clip');
    html.style.overflow = '';
  });
  it('leaves the page to a host dialog that closes while the sheet opens, or opens while it closes', () => {
    const { style } = document.documentElement;
    /** A dialog of the host that locks the page, and puts back what it found: in one kind of effect or the other. */
    const Dialog = ({ use }: { use: typeof React.useEffect }) => {
      use(() => {
        const found = getComputedStyle(document.documentElement).overflow;
        style.overflow = 'hidden';
        return () => { style.overflow = found; };
      }, []);
      return null;
    };
    const page = (use: typeof React.useEffect, sheet: boolean, dialog: boolean) => h('div', null, h(Sheet, { open: sheet, title: 'A', onClose: () => {} }), dialog && h(Dialog, { use }));
    style.overflow = 'visible';
    for (const use of [React.useLayoutEffect, React.useEffect]) for (const steps of [
      [page(use, false, true), page(use, true, true), page(use, true, false), page(use, false, false)],
      [page(use, false, true), page(use, true, false), page(use, false, false)],
      [page(use, true, false), page(use, false, true), page(use, false, false)],
    ]) {
      const seen = steps.map((step, i) => { if (i === 0) mount(step); else act(() => root!.render(step)); return style.overflow; });
      expect(seen.slice(0, -1).filter((one) => one !== 'hidden')).toEqual(steps.length > 3 ? ['visible'] : []);
      expect(seen.at(-1)).toBe('visible');
      act(() => root!.unmount());
      root = undefined;
    }
    style.overflow = '';
  });
  it.each([['', false], [', whose fallback locks the page too', true]])('holds the page again after a Suspense around it has hidden it for a while%s', async (_what, locks) => {
    const { style } = document.documentElement;
    /** Lets go in an effect, which runs after the sheet is shown again. */
    const Wait = () => {
      React.useEffect(() => { if (locks) { style.overflow = 'hidden'; return () => { style.overflow = ''; }; } }, []);
      return 'wait';
    };
    let arrive = () => {};
    let data: Promise<void> | undefined;
    const Rows = () => { if (data) throw data; return h('p', null, 'rows'); };
    const page = (open: boolean) => h(React.Suspense, { fallback: h(Wait) }, h(Sheet, { open, title: 'A', onClose: () => {}, children: h(Rows) }));
    mount(page(true));
    expect(style.overflow).toBe('hidden');
    data = new Promise((resolve) => { arrive = () => { data = undefined; resolve(); }; });
    act(() => root!.render(page(true)));
    expect(style.overflow).toBe(locks ? 'hidden' : '');
    await act(async () => arrive());
    expect(style.overflow).toBe('hidden');
    act(() => root!.render(page(false)));
    expect(style.overflow).toBe('');
  });
  it('leaves no lock when the host changes one side of the overflow meanwhile, and leaves one that is the host\'s', () => {
    const { style } = document.documentElement;
    style.overflowY = 'scroll';
    mount(h(Sheet, { open: true, title: 'A', onClose: () => {} }));
    style.overflowX = 'clip';
    act(() => root!.unmount());
    root = undefined;
    expect([style.overflowX, style.overflowY]).toEqual(['clip', 'scroll']);
    style.cssText = '';
    for (const [change, left] of [[() => { style.overflowX = 'auto'; }, 'auto'], [() => { style.setProperty('overflow', 'hidden', 'important'); }, 'hidden']] as const) {
      mount(h(Sheet, { open: true, title: 'A', onClose: () => {} }));
      change();
      act(() => root!.unmount());
      root = undefined;
      expect([style.overflow, style.overflowX].find(Boolean)).toBe(left);
      expect(style.overflowY).not.toBe('hidden');
      style.cssText = '';
    }
  });
  it('refuses the move of a finger that would scroll the page, and follows one that pulls it down (#75)', () => {
    let closed = 0;
    const sheet = (placement: 'bottom' | 'side') => h(Sheet, { open: true, title: 'T', placement, onClose: () => { closed++; } }, h('p', null, 'text'), h('input', { type: 'range' }));
    mount(sheet('bottom'));
    const at = (selector: string) => document.body.querySelector(selector)!;
    const panel = at('[role=dialog]') as HTMLElement;
    const send = (target: Element, type: string, x: number, y: number) => {
      const e = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches: type === 'touchend' ? [] : [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] });
      act(() => { target.dispatchEvent(e); });
      return e.defaultPrevented;
    };
    const drag = (target: Element, dy: number, end = 'touchend') => {
      send(target, 'touchstart', 0, 100);
      const isRefused = send(target, 'touchmove', 0, 100 + dy);
      const shift = panel.style.transform;
      send(target, end, 0, 100 + dy);
      return [isRefused, shift, closed];
    };
    expect(drag(at('[data-role=scrim]'), -50)).toEqual([true, '', 0]);
    expect(drag(at('p'), 40)).toEqual([true, 'translateY(40px)', 0]);
    expect(drag(at('input'), 90)).toEqual([false, '', 0]); // it has a drag of its own
    expect(drag(at('p'), 90, 'touchcancel')).toEqual([true, 'translateY(90px)', 0]);
    expect(panel.style.transform).toBe('');
    send(at('p'), 'touchstart', 0, 100);
    send(at('p'), 'touchmove', 0, 150);
    act(() => root!.render(sheet('side'))); // the phone is turned
    expect(panel.style.transform).toBe('');
    expect(drag(at('p'), 90)).toEqual([true, '', 0]);
    act(() => root!.render(sheet('bottom')));
    expect(drag(at('p'), 90)).toEqual([true, 'translateY(90px)', 1]);
  });
  it('renders nothing when closed; side panel when placement is side', () => {
    mount(h(Sheet, { open: false, title: 'T', onClose: () => {} }));
    expect(document.body.querySelector('[role=dialog]')).toBeNull();
    act(() => root!.render(h(Sheet, { open: true, title: 'T', placement: 'side', onClose: () => {} })));
    expect(document.body.querySelector('[data-zodal-sheet=side]')).not.toBeNull();
  });
});

describe('Sheet and Escape (#82)', () => {
  const titles = () => [...document.querySelectorAll('[data-zodal-sheet] h2')].map((el) => el.textContent).sort();
  const at = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  const escape = (how: object = {}, target: EventTarget = document.activeElement!) => {
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, composed: true, ...how });
    act(() => { target.dispatchEvent(e); });
    return e.defaultPrevented;
  };
  /** A sheet with a state of its own, as an app nests them. */
  const Own = ({ title, children, open = true }: { title: string; children?: React.ReactNode; open?: boolean }) => {
    const [isOpen, setOpen] = React.useState(open);
    return h(React.Fragment, null, h('button', { id: `open${title}`, onClick: () => setOpen(true) }), h(Sheet, { open: isOpen, title, onClose: () => setOpen(false) }, children));
  };

  it.each([['opened one after the other', false], ['open from the start', true]])('closes one of two nested sheets, %s', (_when, open) => {
    mount(h(React.StrictMode, null, h(Own, { title: 'A', open }, h(Own, { title: 'B', open }))));
    if (!open) for (const id of ['#openA', '#openB']) click(at(id));
    expect(titles()).toEqual(['A', 'B']);
    expect(escape()).toBe(true);
    expect(titles()).toEqual(['A']);
    click(at('#openB'));
    expect(titles()).toEqual(['A', 'B']);
    escape();
    escape();
    expect(titles()).toEqual([]);
    expect(escape({}, document.body)).toBe(false); // for the page again
  });

  it('closes the one opened last of two side by side, wherever the focus is, also when the other renders again', () => {
    const page = (n: number) => h('div', null, h(Own, { title: 'A', open: false, children: h('input', { id: 'inA', 'data-n': n }) }), h(Own, { title: 'B', open: false }));
    mount(page(0));
    for (const id of ['#openB', '#openA']) click(at(id));
    act(() => root!.render(page(1)));
    escape({}, document.body);
    expect(titles()).toEqual(['B']);
    click(at('#openA'));
    escape({}, at('[data-zodal-sheet] h2')); // of B
    expect(titles()).toEqual(['B']);
  });

  it('leaves the sheet open for what takes the key: a suggestion list, a question, an input method, the host', () => {
    const field = { value: [], onChange: () => {}, name: 'tags', onBlur: () => {} };
    mount(h(Own, { title: 'A' },
      h(TagInput as any, { field, config: { name: 'tags', label: 'Tags', options: [{ label: 'rock', value: 'rock' }] }, context: { mode: 'form' } }),
      h(SelectionBar, { count: 3, operations: [{ name: 'rm', label: 'Delete', confirmWithCount: true }], onRun: () => {} } as any),
      h('input', { id: 'own', onKeyDown: (e: React.KeyboardEvent) => e.preventDefault() })));
    const input = at('[data-zodal-tags] input');
    act(() => { input.focus(); input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })); });
    expect(input.getAttribute('aria-expanded')).toBe('true');
    escape({}, input);
    expect([input.getAttribute('aria-expanded'), titles()]).toEqual(['false', ['A']]);
    click(at('[data-action=rm] button'));
    escape(); // where the focus is: on Cancel
    expect([at('[data-role=cancel]'), titles()]).toEqual([null, ['A']]);
    expect(document.activeElement).toBe(at('[data-action=rm] button'));
    escape({}, at('#own'));
    escape({ isComposing: true }, input);
    escape({ keyCode: 229 }, input);
    escape({ repeat: true }, input);
    expect(titles()).toEqual(['A']);
    escape({}, input);
    expect(titles()).toEqual([]);
  });

  it('is for a dialog or a menu over the sheet, and in it, not for the dialog that opened it', () => {
    mount(h('div', null, h('div', { role: 'dialog' }, h('button', { id: 'opener' })), h('div', { role: 'dialog' }, h('button', { id: 'over' })),
      h(Own, { title: 'A', open: false }, h('dialog', { open: true }, h('button', { id: 'native' })), h('div', { role: 'listbox', tabIndex: 0, id: 'list' }))));
    const show = () => { at('#opener').focus(); if (!titles().length) click(at('#openA')); };
    for (const [id, left] of [['#over', ['A']], ['#native', ['A']], ['#opener', []], ['#list', []]] as const) {
      show();
      escape({}, at(id));
      expect([id, titles()]).toEqual([id, left]);
    }
  });

  it('leaves a click and a key in it to the page, not to the row that it is rendered in', () => {
    const Row = () => {
      const [open, setOpen] = React.useState(false);
      return h('div', { id: 'row', onClick: () => setOpen(true), onKeyDown: (e: React.KeyboardEvent) => { if (/^( |Enter|Escape)$/.test(e.key)) e.preventDefault(); rowKeys.push(e.key); } }, 'row', h(Sheet, { open, title: 'A', onClose: () => setOpen(false) }, h('input', { id: 'text' })));
    };
    const rowKeys: string[] = [];
    let heard = 0;
    const onPage = () => { heard++; };
    document.addEventListener('click', onPage);
    mount(h(Row));
    for (const way of ['[data-role=scrim]', '[aria-label=Close]']) {
      click(at('#row'));
      click(at(way));
      expect([way, titles()]).toEqual([way, []]);
    }
    document.removeEventListener('click', onPage);
    expect(heard).toBe(4);
    click(at('#row'));
    const key = (how: KeyboardEventInit) => { const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...how }); act(() => { at('#text').dispatchEvent(e); }); return e.defaultPrevented; };
    expect([key({ key: ' ' }), key({ key: 'Enter' }), key({ key: 'k', metaKey: true }), key({ key: 'Tab' })]).toEqual([false, false, false, false]);
    act(() => { at('#text').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
    expect(titles()).toEqual([]); // not taken by the row, whatever it does on Escape
    expect(rowKeys).toEqual(['k', 'Tab']);
  });

  it('closes over a dialog of the host that refuses the key to stay open, after what is open in the sheet', () => {
    const refuse = (e: KeyboardEvent) => { if (e.key === 'Escape') e.preventDefault(); }; // as `onEscapeKeyDown` of Radix
    document.addEventListener('keydown', refuse, true);
    mount(h('div', null, h('div', { role: 'dialog' }, h('button', { id: 'opener' })), h(Own, { title: 'A', open: false },
      h('input', { id: 'own', onKeyDown: (e: React.KeyboardEvent) => e.preventDefault() }), h(Own, { title: 'B', open: false }))));
    at('#opener').focus();
    for (const id of ['#openA', '#openB']) click(at(id));
    const over = document.body.appendChild(document.createElement('div')); // a list of the host for a field in the sheet
    over.setAttribute('role', 'listbox');
    escape();
    expect(titles()).toEqual(['A', 'B']);
    over.remove();
    escape();
    expect(titles()).toEqual(['A']);
    escape({}, at('#own'));
    expect(titles()).toEqual(['A']);
    const drawer = document.body.appendChild(document.createElement('div')); // always in the page, closed now
    drawer.innerHTML = '<div role="dialog"></div>';
    drawer.setAttribute('inert', '');
    escape();
    expect(titles()).toEqual([]);
    drawer.remove();
    document.removeEventListener('keydown', refuse, true);
  });

  it('closes the one that is left when the app closes the other, over a dialog that refuses the key', () => {
    const refuse = (e: KeyboardEvent) => { if (e.key === 'Escape') e.preventDefault(); };
    document.addEventListener('keydown', refuse, true);
    let closed = 0;
    const page = (both: boolean) => h('div', null, h(Sheet, { key: 'A', open: both, title: 'A', onClose: () => {} }), h(Sheet, { key: 'B', open: true, title: 'B', onClose: () => { closed++; } }));
    mount(page(true));
    act(() => root!.render(page(false)));
    escape();
    document.removeEventListener('keydown', refuse, true);
    expect(closed).toBe(1);
  });

  it('closes one of two, also when a shortcut of the whole page takes the key', () => {
    const clear = (e: KeyboardEvent) => { if (e.key === 'Escape') e.preventDefault(); };
    document.addEventListener('keydown', clear);
    mount(h(Own, { title: 'A', open: false }, h('input', { id: 'own', onKeyDown: (e: React.KeyboardEvent) => e.preventDefault() }), h(Own, { title: 'B', open: false })));
    for (const id of ['#openA', '#openB']) click(at(id));
    escape();
    expect(titles()).toEqual(['A']);
    escape({}, at('#own'));
    expect(titles()).toEqual(['A']);
    escape();
    expect(titles()).toEqual([]);
    document.removeEventListener('keydown', clear);
  });

  it('is not for a sheet that a Suspense hides', () => {
    const never = new Promise<void>(() => {});
    const Rows = ({ waits }: { waits: boolean }) => { if (waits) throw never; return null; };
    const closed: string[] = [];
    const page = (waits: boolean) => h('div', null, h(Sheet, { open: true, title: 'A', onClose: () => { closed.push('A'); } }),
      h(React.Suspense, { fallback: null }, h(Sheet, { open: true, title: 'B', onClose: () => { closed.push('B'); }, children: h(Rows, { waits }) })));
    mount(page(false));
    act(() => root!.render(page(true)));
    escape({}, document.body);
    expect(closed).toEqual(['A']);
  });

  it('a question takes the focus only for a press on it', () => {
    let now = 0;
    let runs = 0;
    let undo = false;
    const run = () => { runs++; if (undo) at('#undo').focus(); };
    const page = (more: object = {}) => h('div', null, h('input', { id: 'search' }), h('button', { id: 'undo' }),
      h(ConfirmButton, { label: 'Delete', confirmText: 'Delete 3?', role: 'rm', run, now: () => now, ...more }));
    const focused = () => { const el = document.activeElement as HTMLElement; return el.id || el.dataset.role; };
    const ask = () => click(at('[data-role=rm]'));
    mount(page());
    ask();
    expect(focused()).toBe('cancel');
    const held = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true });
    act(() => { at('[data-role=cancel]').dispatchEvent(held); });
    expect(held.defaultPrevented).toBe(true);
    at('#search').focus();
    act(() => root!.render(page({ disabled: true })));
    act(() => root!.render(page()));
    expect([!!at('[data-role=cancel]'), focused()]).toEqual([true, 'search']); // still asks
    click(at('[data-role=cancel]'));
    expect(focused()).toBe('rm');
    at('#search').focus();
    act(() => root!.render(page({ confirmText: undefined })));
    act(() => root!.render(page()));
    expect(focused()).toBe('search');
    for (const [moves, to] of [[false, 'rm'], [true, 'undo']] as const) {
      undo = moves;
      ask();
      now += 1000;
      at('[data-role=rm]').focus();
      click(at('[data-role=rm]'));
      expect(focused()).toBe(to);
    }
    expect(runs).toBe(2);
    // What `run` draws has `autoFocus`, and stands before the button.
    const App = () => {
      const [isDone, setDone] = React.useState(false);
      return h('div', null, isDone ? h('input', { id: 'reason', autoFocus: true }) : null, h(ConfirmButton, { label: 'Delete', confirmText: 'Delete 3?', role: 'rm', run: () => setDone(true), now: () => now }));
    };
    act(() => root!.render(h(App)));
    ask();
    now += 1000;
    ask();
    expect(focused()).toBe('reason');
  });

  it('still closes, and in the same order, when its container changes', () => {
    const [one, two] = [1, 2].map(() => document.body.appendChild(document.createElement('div')));
    const frame = document.body.appendChild(document.createElement('iframe'));
    const closed: string[] = [];
    const page = (container?: HTMLElement) => h('div', null, ...['A', 'B'].map((title) => h(Sheet, { key: title, open: true, title, container: title === 'A' ? container : undefined, onClose: () => { closed.push(title); } })));
    mount(page(one));
    act(() => root!.render(page(two)));
    escape({}, document.body);
    expect(closed).toEqual(['B']);
    act(() => root!.render(h('div', null, h(Sheet, { key: 'A', open: true, title: 'A', container: frame.contentDocument!.body, onClose: () => { closed.push('A'); } }))));
    escape({}, frame.contentDocument!.querySelector('[role=dialog]')!);
    expect(closed).toEqual(['B', 'A']);
    expect([document.documentElement.style.overflow, frame.contentDocument!.documentElement.style.overflow]).toEqual(['', 'hidden']);
    act(() => root!.unmount());
    root = undefined;
    for (const el of [one, two, frame]) el!.remove();
  });

  it('is heard in the document of its container too', () => {
    const frame = document.body.appendChild(document.createElement('iframe'));
    let closed = 0;
    mount(h(Sheet, { open: true, title: 'A', container: frame.contentDocument!.body, onClose: () => { closed++; } }));
    escape({}, frame.contentDocument!.querySelector('[role=dialog]')!);
    escape({}, document.body);
    expect(closed).toBe(2);
    act(() => root!.unmount());
    root = undefined;
    frame.remove();
  });
});

describe('Sheet and the focus (#79)', () => {
  const at = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  const active = () => document.activeElement as HTMLElement;
  const page = (open: boolean, children: React.ReactNode = h('input', { id: 'in' }), more: object = {}) => h('div', null,
    h('button', { id: 'opener' }), h('button', { id: 'behind' }), h('div', { role: 'menu' }, h('button', { id: 'above' })),
    h(Sheet, { open, title: 'T', placement: 'side', onClose: () => {}, ...more }, children));
  const show = (open: boolean, ...rest: [React.ReactNode?, object?]) => act(() => root!.render(page(open, ...rest)));
  const start = () => { mount(page(false)); at('#opener').focus(); };
  const key = (name: string, how: object = {}, type = 'keydown') => act(() => { active().dispatchEvent(new KeyboardEvent(type, { key: name, bubbles: true, ...how })); });
  const focus = (selector: string) => act(() => at(selector).focus());

  it('goes into it, and back to what opened it', () => {
    start();
    show(true);
    expect(active()).toBe(at('[role=dialog]'));
    show(false);
    expect(active()).toBe(at('#opener'));
  });

  it('stays with a child that takes it, also in strict mode, and then goes back too', () => {
    start();
    act(() => root!.render(h(React.StrictMode, null, page(false))));
    at('#opener').focus();
    act(() => root!.render(h(React.StrictMode, null, page(true, h('input', { id: 'in', autoFocus: true })))));
    expect(active().id).toBe('in');
    act(() => root!.render(h(React.StrictMode, null, page(false))));
    expect(active().id).toBe('opener');
  });

  it('is left where the host put it when the sheet closes', () => {
    start();
    show(true);
    focus('#behind');
    show(false);
    expect(active().id).toBe('behind');
  });

  it('goes round at both ends, past what does not take it', () => {
    start();
    show(true, [h('input', { id: 'in', key: 1 }), h('button', { key: 2, disabled: true }), h('div', { key: 3, tabIndex: -1 })]);
    const [before, after] = [...document.querySelectorAll<HTMLElement>('[data-role=focus-guard]')];
    act(() => after!.focus());
    expect(active().getAttribute('aria-label')).toBe('Close');
    act(() => before!.focus());
    expect(active().id).toBe('in');
  });

  it('comes in by the near end when Tab takes it from the page to a guard', () => {
    start();
    show(true);
    const [before, after] = [...document.querySelectorAll<HTMLElement>('[data-role=focus-guard]')];
    focus('#behind');
    act(() => before!.focus());
    expect(active().getAttribute('aria-label')).toBe('Close');
    focus('#behind');
    act(() => after!.focus());
    expect(active().id).toBe('in');
  });

  it('goes on at the chosen radio button of a group, and where a group of controls gives it on', () => {
    start();
    const radio = (id: string, more: object = {}) => h('input', { key: id, type: 'radio', name: 'r', id, readOnly: true, ...more });
    const last = () => act(() => { document.querySelector<HTMLElement>('[data-role=focus-guard]')!.focus(); });
    const toFirst = () => focus('[role=dialog] [aria-label=Close]');
    show(true, [radio('a', { checked: true }), radio('b')]);
    toFirst();
    last();
    expect(active().id).toBe('a');
    show(true, [radio('a'), radio('b')]);
    show(true, [h('button', { key: 1, id: 'one' }), h('div', { key: 2, tabIndex: 0, onFocus: (e: React.FocusEvent) => (e.currentTarget.firstChild as HTMLElement).focus() }, h('button', { id: 'item', tabIndex: -1 }))]);
    toFirst();
    last();
    expect(active().id).toBe('item');
  });

  it('comes back when Tab takes it from the sheet to the page behind, once for a press', () => {
    start();
    show(true);
    focus('#in');
    key('Tab');
    focus('#behind');
    expect(active().getAttribute('aria-label')).toBe('Close');
    focus('#behind'); // a focus trap takes it back
    expect(active().id).toBe('behind');
    focus('#in');
    key('Tab', { shiftKey: true });
    focus('#behind');
    expect(active().id).toBe('in');
  });

  it('stays where the host put it, also after a Tab, and with Tab from there, and in what is above the sheet', () => {
    start();
    show(true);
    focus('#in');
    key('Tab');
    key('Tab', {}, 'keyup');
    focus('#behind');
    expect(active().id).toBe('behind');
    key('Tab');
    focus('#opener');
    expect(active().id).toBe('opener');
    focus('#in');
    key('Tab');
    focus('#above');
    expect(active().id).toBe('above');
  });

  /** As Radix's menus and dialogs do: when it goes, it gives the focus back a moment later. */
  const LateMenu = ({ onPick }: { onPick: () => void }) => {
    React.useEffect(() => () => { setTimeout(() => document.getElementById('trigger')?.focus()); }, []);
    return h('div', { role: 'menu' }, h('button', { id: 'item', onClick: onPick }));
  };
  it.each([[false, 0], [true, 0], [false, 30]])('comes back when the menu it was opened from gives it to the page behind, a moment later (autoFocus: %s, menu gone after %s ms)', async (autoFocus, exit) => {
    const App = () => {
      const [menu, setMenu] = React.useState(true);
      const [open, setOpen] = React.useState(false);
      const pick = () => { setOpen(true); if (exit) setTimeout(() => setMenu(false), exit); else setMenu(false); };
      return h('div', null, h('button', { id: 'trigger' }), h('button', { id: 'behind' }), menu ? h(LateMenu, { onPick: pick }) : null,
        h(Sheet, { open, title: 'T', onClose: () => setOpen(false) }, h('input', { id: 'in', autoFocus })));
    };
    mount(h(App));
    focus('#item');
    click(at('#item'));
    key('Enter', {}, 'keyup'); // of the key that picked it
    for (const ms of [exit + 5, 5]) await act(() => new Promise((done) => { setTimeout(done, ms); })); // React draws at the end of each
    expect(active()).toBe(at(autoFocus ? '#in' : '[role=dialog]'));
    focus('#behind'); // only once: the host may mean it
    expect(active().id).toBe('behind');
    focus('#in');
    click(at('[aria-label=Close]'));
    expect(active().id).toBe('trigger');
  });

  it('is left where the host puts it, a moment later, when what opened it was drawn anew', async () => {
    const App = () => {
      const [open, setOpen] = React.useState(false);
      return h('div', null, h('button', { key: String(open), id: 'opener', onClick: () => setOpen(true) }), h('button', { id: 'behind' }), h(Sheet, { open, title: 'T', onClose: () => {} }));
    };
    mount(h(App));
    focus('#opener');
    click(at('#opener'));
    focus('#behind');
    expect(active().id).toBe('behind');
  });

  it('is left in a sheet above that is open from the start', () => {
    mount(h(Sheet, { open: true, title: 'A', onClose: () => {} }, h(Sheet, { open: true, title: 'B', onClose: () => {} })));
    expect(active().querySelector('h2')!.textContent).toBe('B');
  });

  it.each([['at once', false], ['at once, to a field that takes it', true], ['later', false]])('goes back to the opener of a sheet that gave way to this one %s', (when, autoFocus) => {
    const two = (a: boolean, b: boolean) => h(React.StrictMode, null, h('button', { id: 'opener' }),
      h(Sheet, { open: a, title: 'A', onClose: () => {} }, h('button', { id: 'toB' })),
      h(Sheet, { open: b, title: 'B', onClose: () => {} }, h('input', { id: 'inB', autoFocus })));
    mount(two(false, false));
    focus('#opener');
    act(() => root!.render(two(true, false)));
    focus('#toB');
    if (when === 'later') act(() => root!.render(two(true, true)));
    act(() => root!.render(two(false, true)));
    act(() => root!.render(two(false, false)));
    expect(active().id).toBe('opener');
  });

  it.each([false, true])('goes back to what a dialog of the host gave it to, when that gave way to the sheet (autoFocus: %s)', (autoFocus) => {
    const HostDialog = () => {
      React.useEffect(() => {
        const before = document.activeElement as HTMLElement;
        at('#inDialog').focus();
        return () => before.focus();
      }, []);
      return h('div', { role: 'dialog' }, h('button', { id: 'inDialog' }));
    };
    const both = (dialog: boolean, sheet: boolean) => h('div', null, h('button', { id: 'opener' }), dialog ? h(HostDialog) : null,
      h(Sheet, { open: sheet, title: 'T', onClose: () => {} }, h('input', { id: 'in', autoFocus })));
    mount(both(false, false));
    focus('#opener');
    act(() => root!.render(both(true, false)));
    expect(active().id).toBe('inDialog');
    act(() => root!.render(both(false, true)));
    act(() => root!.render(both(false, false)));
    expect(active().id).toBe('opener');
  });

  it('a sheet whose opener was moved into it closes', () => {
    start();
    const moved = (el: HTMLElement | null) => { if (el) el.append(at('#tool')); };
    document.body.append(Object.assign(document.createElement('button'), { id: 'tool' }));
    at('#tool').focus();
    show(true, h('div', { ref: moved }));
    show(false);
    expect(active()).toBe(document.body);
  });

  it('comes in at the end that the key goes to, from nowhere too', () => {
    start();
    show(true);
    const [before, after] = [...document.querySelectorAll<HTMLElement>('[data-role=focus-guard]')];
    act(() => active().blur());
    key('Tab');
    act(() => before!.focus());
    expect(active().getAttribute('aria-label')).toBe('Close');
    act(() => active().blur());
    key('Tab', { shiftKey: true });
    act(() => after!.focus());
    expect(active().id).toBe('in');
  });

  it.each([['a press', () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))], ['the window losing the keyboard', () => window.dispatchEvent(new Event('blur'))]])('is not brought back after %s, though the keyup of Tab was not seen', (_, happens) => {
    start();
    show(true);
    focus('#in');
    key('Tab');
    act(() => { happens(); });
    focus('#behind');
    expect(active().id).toBe('behind');
  });

  it('goes back to the opener of the sheet before, when that one gave way to this', () => {
    const two = (a: boolean, b: boolean) => h('div', null, h('button', { id: 'opener' }),
      h(Sheet, { open: a, title: 'A', onClose: () => {} }, h('button', { id: 'toB' })), h(Sheet, { open: b, title: 'B', onClose: () => {} }));
    mount(two(false, false));
    focus('#opener');
    act(() => root!.render(two(true, false)));
    focus('#toB');
    act(() => root!.render(two(false, true)));
    expect(active().querySelector('h2')!.textContent).toBe('B');
    act(() => root!.render(two(false, false)));
    expect(active().id).toBe('opener');
  });

  it('is not fought over with a trap around the opener', () => {
    start();
    const trap = (e: FocusEvent) => { if ((e.target as HTMLElement).id !== 'opener') at('#opener').focus(); };
    document.addEventListener('focusin', trap);
    show(true);
    key('Tab');
    focus('#behind');
    document.removeEventListener('focusin', trap);
    expect(active().id).toBe('opener');
  });

  it('is kept in a sheet that is mounted in a shadow tree', () => {
    start();
    const host = document.body.appendChild(document.createElement('div'));
    const container = host.attachShadow({ mode: 'closed' }).appendChild(document.createElement('div'));
    show(true, h('input', { id: 'in' }), { container });
    act(() => container.querySelector<HTMLElement>('#in')!.focus());
    key('Tab', { shiftKey: true });
    focus('#behind');
    expect((container.getRootNode() as ShadowRoot).activeElement!.id).toBe('in');
  });
});

describe('SelectionBar: refusal lines and confirmation (absorbed from ActionBar)', () => {
  const noun = { one: 'song', many: 'songs' };
  const bulk = [
    { name: 'add', label: 'Add', icon: 'a', past: 'added', eligible: 9, refusedReason: 'no file' },
    { name: 'rm', label: 'Delete', icon: 'x', variant: 'destructive' as const, confirmWithCount: true },
    { name: 'tag', label: 'Tag', icon: 't' },
  ];
  it('an operation that refuses some of the selection shows its refusal line before the click', () => {
    const c = mount(h(SelectionBar, { count: 12, operations: bulk, icons, noun, onRun: () => {} }));
    expect(c.querySelector('[data-action=add] [data-role=refusal]')!.textContent).toBe("3 of 12 can't be added: no file");
    // an unrefused, unconfirmed operation stays an icon button on the bar
    expect(c.querySelector('[data-action=tag]')).toBeNull();
    expect(c.querySelector('button[aria-label=Tag]')).not.toBeNull();
  });
  it('confirmWithCount asks with the count before running; a plain confirm stays the host\'s', async () => {
    const ran: string[] = [];
    const c = mount(h(SelectionBar, { count: 12, operations: [...bulk, { name: 'host', label: 'Host', confirm: true }], icons, noun, onRun: (o) => { ran.push(o.name); } }));
    click(c.querySelector('[data-action=rm] [data-role=action]'));
    expect(ran).toEqual([]);
    expect(c.querySelector('[data-action=rm] [data-role=action]')!.textContent).toBe('Delete 12 songs?');
    click(c.querySelector('[data-action=rm] [data-role=cancel]'));
    expect(ran).toEqual([]);
    expect(c.querySelector('[data-action=host]')).toBeNull(); // not drawn as a bulk button: the host confirms
  });
  it('no close button without onClose', () => {
    const c = mount(h(SelectionBar, { count: 2, operations: [], onRun: () => {} }));
    expect(c.querySelector('[data-role=close]')).toBeNull();
  });
});
