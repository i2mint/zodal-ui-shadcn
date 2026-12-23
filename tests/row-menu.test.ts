/** RowMenu and NameInput (i2mint/zodal#163): the row's "more" menu and a name typed in place. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { RowMenu, MenuItem, MenuSeparator, NameInput, groupMenuOperations } from '../src/index.js';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const h = React.createElement;
let root: Root | undefined;
let container: HTMLElement | undefined;
beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => { act(() => root?.unmount()); container?.remove(); root = undefined; });
function mount(el: React.ReactElement): HTMLElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
  return container;
}
const click = (el: Element | null) => act(() => { el!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const key = (target: EventTarget, k: string, extra: KeyboardEventInit = {}) => act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra })); });
const menu = () => document.querySelector('[role=menu]');
const ops = [
  { name: 'trash', label: 'Move to Trash', variant: 'destructive' },
  { name: 'use', label: 'Use' },
  { name: 'rename', label: 'Rename' },
];

describe('RowMenu', () => {
  it('groups what removes something last, after a separator, from the collection operations', () => {
    expect(groupMenuOperations(ops).danger.map((o) => o.name)).toEqual(['trash']);
    const run: string[] = [];
    mount(h(RowMenu, { label: 'More for hum.wav', operations: ops, onRun: (op) => { run.push(op.name); } }));
    const trigger = document.querySelector('[aria-label="More for hum.wav"]')!;
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    click(trigger);
    const children = Array.from(menu()!.children);
    expect(children.map((e) => (e.getAttribute('role') === 'separator' ? '|' : e.textContent))).toEqual(['Use', 'Rename', '|', 'Move to Trash']);
    expect(children.at(-1)!.getAttribute('data-variant')).toBe('destructive');
    click(children[0]!);
    expect(run).toEqual(['use']);
    expect(menu()).toBeNull();
  });

  it('is mounted outside the row (a portal), and its presses never reach the row', () => {
    const rowClicks: string[] = [];
    const c = mount(h('div', { onClick: () => rowClicks.push('row') }, h(RowMenu, { operations: ops, onRun: () => {} })));
    click(c.querySelector('[data-role=more]'));
    expect(c.querySelector('[role=menu]')).toBeNull();
    expect(menu()).not.toBeNull();
    click(document.querySelector('[role=menuitem]'));
    expect(rowClicks).toEqual([]);
  });

  it('a press on the backdrop closes it and does nothing else; scrolling does not close it', () => {
    const run = vi.fn();
    mount(h(RowMenu, { operations: ops, onRun: run }));
    click(document.querySelector('[data-role=more]'));
    act(() => { window.dispatchEvent(new Event('scroll')); });
    expect(menu()).not.toBeNull();
    click(document.querySelector('[data-role=menu-backdrop]'));
    expect(menu()).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });

  it('focuses its first entry; arrows, Home and End move; Escape closes, refocuses the button and is not seen by the list', () => {
    const listEscapes: string[] = [];
    const c = mount(h('div', { onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Escape') listEscapes.push('list'); } }, h(RowMenu, { operations: ops, onRun: () => {} })));
    const trigger = c.querySelector('[data-role=more]') as HTMLElement;
    click(trigger);
    const items = Array.from(document.querySelectorAll('[role=menuitem]'));
    expect(document.activeElement).toBe(items[0]);
    key(document.activeElement!, 'ArrowDown');
    expect(document.activeElement).toBe(items[1]);
    key(document.activeElement!, 'End');
    expect(document.activeElement).toBe(items[2]);
    key(document.activeElement!, 'ArrowDown');
    expect(document.activeElement).toBe(items[0]);
    key(document.activeElement!, 'Escape');
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(listEscapes).toEqual([]);
  });

  it('one menu open at a time; children get close; disabled entries are skipped by the keys', () => {
    mount(h('div', null,
      h(RowMenu, { label: 'A', children: (close) => [h(MenuItem, { key: 'x', onSelect: close }, 'X'), h(MenuItem, { key: 'y', disabled: true, description: 'no file' }, 'Y'), h(MenuSeparator, { key: 's' }), h(MenuItem, { key: 'z', variant: 'destructive' }, 'Z')] }),
      h(RowMenu, { label: 'B', operations: ops, onRun: () => {} })));
    click(document.querySelector('[aria-label=A]'));
    expect(menu()!.getAttribute('aria-label')).toBe('A');
    key(document.activeElement!, 'ArrowDown');
    expect(document.activeElement!.textContent).toBe('Z');
    click(document.querySelector('[aria-label=B]'));
    expect(document.querySelectorAll('[role=menu]')).toHaveLength(1);
    expect(menu()!.getAttribute('aria-label')).toBe('B');
  });

  it('opens above its button when there is no room below, and keeps to the viewport', () => {
    mount(h(RowMenu, { operations: ops, onRun: () => {} }));
    const trigger = document.querySelector('[data-role=more]') as HTMLElement;
    const rect = (r: Partial<DOMRect>) => () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}), ...r }) as DOMRect;
    trigger.getBoundingClientRect = rect({ top: 700, bottom: 736, right: 1000 });
    const proto = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = rect({ height: 200 });
    try {
      Object.defineProperty(window, 'innerHeight', { value: 768, configurable: true });
      Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
      click(trigger);
      const style = (menu() as HTMLElement).style;
      expect(style.bottom).toBe(`${768 - 700 + 4}px`);
      expect(style.top).toBe('');
      expect(style.right).toBe('24px');
      expect(style.maxHeight).toBe(`${700 - 4 - 8}px`); // up to the viewport's edge, no further
    } finally {
      HTMLElement.prototype.getBoundingClientRect = proto;
    }
  });
});

describe('RowMenu, review fixes', () => {
  const rect = (r: Partial<DOMRect>) => () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}), ...r }) as DOMRect;
  const viewport = (w: number, hgt: number) => {
    Object.defineProperty(window, 'innerHeight', { value: hgt, configurable: true });
    Object.defineProperty(window, 'innerWidth', { value: w, configurable: true });
  };

  it('picking an entry or pressing the backdrop gives the focus back to the button', () => {
    mount(h(RowMenu, { operations: ops, onRun: () => {} }));
    const trigger = document.querySelector('[data-role=more]') as HTMLElement;
    click(trigger);
    click(document.querySelector('[role=menuitem]'));
    expect(document.activeElement).toBe(trigger);
    click(trigger);
    (document.activeElement as HTMLElement).blur(); // a mouse press on the backdrop takes the focus away first
    click(document.querySelector('[data-role=menu-backdrop]'));
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('an entry that moves the focus keeps it', () => {
    const elsewhere = document.createElement('input');
    document.body.appendChild(elsewhere);
    mount(h(RowMenu, { children: (close: () => void) => h(MenuItem, { onSelect: () => { elsewhere.focus(); close(); } }, 'Rename') }));
    click(document.querySelector('[data-role=more]'));
    click(document.querySelector('[role=menuitem]'));
    expect(document.activeElement).toBe(elsewhere);
  });

  it('a list taller than the room scrolls inside itself and stays on the screen, also near the left edge', () => {
    mount(h(RowMenu, { operations: ops, onRun: () => {} }));
    const trigger = document.querySelector('[data-role=more]') as HTMLElement;
    trigger.getBoundingClientRect = rect({ top: 150, bottom: 186, right: 40 });
    const proto = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = rect({ height: 420, width: 224 });
    try {
      viewport(360, 360);
      click(trigger);
      const style = (menu() as HTMLElement).style;
      // Fits on neither side: the roomier one (below: 162px against 138px above), scrolling inside.
      expect(style.top).toBe('190px');
      expect(style.maxHeight).toBe(`${360 - 8 - 190}px`);
      expect(style.right).toBe(`${360 - 8 - 224}px`); // its left edge at 8px, not off the screen
      expect(menu()!.className).toContain('overflow-y-auto');
      expect(menu()!.className).not.toContain('touch-none');
    } finally {
      HTMLElement.prototype.getBoundingClientRect = proto;
    }
  });

  it('keeps its side when the list grows, and is not placed again when nothing moved', () => {
    let grown: () => void = () => {};
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { grown = cb; } observe() {} disconnect() {} });
    const proto = HTMLElement.prototype.getBoundingClientRect;
    let renders = 0;
    try {
      viewport(1024, 768);
      mount(h(RowMenu, { children: () => { renders += 1; return h(MenuItem, null, 'One'); } }));
      const trigger = document.querySelector('[data-role=more]') as HTMLElement;
      trigger.getBoundingClientRect = rect({ top: 500, bottom: 536, right: 1000 });
      HTMLElement.prototype.getBoundingClientRect = rect({ height: 100, width: 224 });
      click(trigger);
      const style = (menu() as HTMLElement).style;
      expect(style.top).toBe('540px');
      HTMLElement.prototype.getBoundingClientRect = rect({ height: 400, width: 224 }); // fits only above now
      const before = renders;
      act(() => grown());
      expect([style.top, style.bottom, style.maxHeight]).toEqual(['540px', '', `${768 - 8 - 540}px`]);
      act(() => { window.dispatchEvent(new Event('scroll')); });
      expect(renders).toBe(before);
      trigger.getBoundingClientRect = rect({ top: 400, bottom: 436, right: 1000 });
      act(() => { window.dispatchEvent(new Event('scroll')); });
      expect(style.top).toBe('440px'); // it does follow its button
    } finally {
      HTMLElement.prototype.getBoundingClientRect = proto;
      vi.unstubAllGlobals();
    }
  });

  it('inside an open native dialog the list is mounted in it, else on the body', () => {
    const c = mount(h('dialog', { open: true }, h(RowMenu, { operations: ops, onRun: () => {} })));
    click(c.querySelector('[data-role=more]'));
    expect(c.querySelector('dialog')!.contains(menu())).toBe(true);
    expect(document.activeElement!.textContent).toBe('Use');
  });

  it('a field inside the menu keeps its own Escape', () => {
    const done: (string | null)[] = [];
    mount(h(RowMenu, { children: () => h(NameInput, { label: 'Name', onDone: (n) => { done.push(n); } }) }));
    click(document.querySelector('[data-role=more]'));
    key(document.querySelector('[role=menu] input')!, 'Escape');
    expect(done).toEqual([null]);
    expect(menu()).not.toBeNull(); // the field's Escape, not the menu's
    key(menu()!, 'Escape');
    expect(menu()).toBeNull();
  });

  it('a running operation keeps the button pending (no second run), and a failure marks it', async () => {
    let finish!: (ok: boolean) => void;
    const runs: string[] = [];
    mount(h(RowMenu, { operations: ops, onRun: (op) => { runs.push(op.name); return new Promise<void>((res, rej) => { finish = (ok) => (ok ? res() : rej(new Error('no'))); }); } }));
    const trigger = document.querySelector('[data-role=more]') as HTMLElement;
    click(trigger);
    click(document.querySelector('[role=menuitem]'));
    expect(trigger.hasAttribute('data-pending')).toBe(true);
    expect(trigger.getAttribute('aria-busy')).toBe('true');
    click(trigger);
    expect(menu()).toBeNull(); // not while it runs
    await act(async () => { finish(false); await Promise.resolve(); });
    expect(trigger.hasAttribute('data-pending')).toBe(false);
    expect(trigger.getAttribute('data-status')).toBe('error');
    click(trigger);
    expect(menu()).not.toBeNull();
    expect(trigger.hasAttribute('data-status')).toBe(false);
    expect(runs).toEqual(['use']);
  });

  it("a press on the button never reaches the row (its long press), and Tab out of the menu closes it", () => {
    const row: string[] = [];
    const c = mount(h('div', { onPointerDown: () => row.push('down'), onContextMenu: () => row.push('menu') }, h(RowMenu, { operations: ops, onRun: () => {} }), h('button', { id: 'next' }, 'next')));
    const trigger = c.querySelector('[data-role=more]')!;
    act(() => { trigger.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 })); });
    act(() => { trigger.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })); });
    expect(row).toEqual([]);
    click(trigger);
    const first = document.querySelector('[role=menuitem]')!;
    act(() => { first.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: c.querySelector('#next') })); });
    expect(menu()).toBeNull();
  });
});

describe('RowMenu, second review', () => {
  it('under StrictMode, an operation that settles frees the button', async () => {
    let finish!: () => void;
    mount(h(React.StrictMode, null, h(RowMenu, { operations: ops, onRun: () => new Promise<void>((res) => { finish = res; }) })));
    const trigger = document.querySelector('[data-role=more]') as HTMLElement;
    click(trigger);
    click(document.querySelector('[role=menuitem]'));
    expect(trigger.hasAttribute('data-pending')).toBe(true);
    await act(async () => { finish(); await Promise.resolve(); });
    expect(trigger.hasAttribute('data-pending')).toBe(false);
    click(trigger);
    expect(menu()).not.toBeNull();
  });

  it("the menu's keys and focus never reach the row; a field inside keeps Home, End and the arrows", () => {
    const row: string[] = [];
    mount(h('div', { onKeyDown: (e: React.KeyboardEvent) => row.push(e.key), onFocus: () => row.push('focus') },
      h(RowMenu, { children: () => [h(MenuItem, { key: 'a' }, 'A'), h('input', { key: 'f', 'aria-label': 'Field' })] })));
    click(document.querySelector('[data-role=more]'));
    row.length = 0;
    const entry = document.querySelector('[role=menuitem]')!;
    key(entry, 'Enter');
    key(entry, 'Delete');
    key(entry, 'ArrowDown');
    expect(row).toEqual([]);
    const field = document.querySelector('[role=menu] input') as HTMLInputElement;
    act(() => { field.focus(); });
    const home = new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true });
    act(() => { field.dispatchEvent(home); });
    expect(home.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(field);
  });

  it('a throwing operation, or a command failure, marks the button', () => {
    let mode: 'throw' | 'fail' = 'throw';
    mount(h(RowMenu, { operations: ops, onRun: () => { if (mode === 'throw') throw new Error('no'); return { ok: false, error: { code: 'x', message: 'no' } }; } }));
    const trigger = document.querySelector('[data-role=more]') as HTMLElement;
    click(trigger);
    click(document.querySelector('[role=menuitem]'));
    expect(trigger.getAttribute('data-status')).toBe('error');
    mode = 'fail';
    click(trigger);
    click(document.querySelector('[role=menuitem]'));
    expect(trigger.getAttribute('data-status')).toBe('error');
  });

  it('Escape closes a menu with nothing to focus, from its button', () => {
    mount(h(RowMenu, { children: () => h('p', null, 'Nothing to do') }));
    const trigger = document.querySelector('[data-role=more]') as HTMLElement;
    click(trigger);
    act(() => { trigger.focus(); });
    key(trigger, 'Escape');
    expect(menu()).toBeNull();
  });
});

describe('RowMenu, third review', () => {
  it('inside a modal dialog (body pointer-events none): takes presses, and its Escape is taken before the dialog sees it', () => {
    const dialogEscapes: string[] = [];
    const listen = (e: KeyboardEvent) => { if (e.key === 'Escape') dialogEscapes.push('dialog'); };
    document.addEventListener('keydown', listen, true); // as Radix listens
    try {
      mount(h(RowMenu, { operations: ops, onRun: () => {} }));
      click(document.querySelector('[data-role=more]'));
      expect((menu() as HTMLElement).style.pointerEvents).toBe('auto');
      expect((document.querySelector('[data-role=menu-backdrop]') as HTMLElement).style.pointerEvents).toBe('auto');
      key(document.activeElement!, 'Escape');
      expect(menu()).toBeNull();
      expect(dialogEscapes).toEqual([]);
    } finally {
      document.removeEventListener('keydown', listen, true);
    }
  });

  it("a key with a modifier reaches the page; the button's own keys do not reach the row", () => {
    const page: string[] = [];
    const row: string[] = [];
    const onPage = (e: KeyboardEvent) => page.push(e.key);
    document.addEventListener('keydown', onPage);
    try {
      mount(h('div', { onKeyDown: (e: React.KeyboardEvent) => row.push(e.key) }, h(RowMenu, { operations: ops, onRun: () => {} })));
      const trigger = document.querySelector('[data-role=more]') as HTMLElement;
      key(trigger, 'Delete');
      key(trigger, 'Enter');
      expect(row).toEqual([]);
      click(trigger);
      key(document.activeElement!, 'k', { metaKey: true });
      expect(page).toContain('k');
    } finally {
      document.removeEventListener('keydown', onPage);
    }
  });

  it('Tab out of the menu closes it and leaves the focus on its button for the browser to move on', () => {
    mount(h(RowMenu, { operations: ops, onRun: () => {} }));
    const trigger = document.querySelector('[data-role=more]') as HTMLElement;
    click(trigger);
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => { document.activeElement!.dispatchEvent(tab); });
    expect(menu()).toBeNull();
    expect(tab.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('a disabled entry shows no press', () => {
    mount(h(RowMenu, { children: () => h(MenuItem, { disabled: true }, 'Off') }));
    click(document.querySelector('[data-role=more]'));
    const off = document.querySelector('[role=menuitem]')!;
    act(() => { off.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 })); });
    expect(off.hasAttribute('data-pressed')).toBe(false);
  });
});

describe('RowMenu, an outer overlay or a new container', () => {
  const open = () => click(document.querySelector('[data-role=more]'));
  const fire = (target: Element, type: string, extra: object = {}) =>
    act(() => { target.dispatchEvent(Object.assign(new Event(type), extra)); });
  /** A RowMenu rendered inside `<outer><inner>` elements. */
  const nested = (outer: string, inner: string, props: object = {}) =>
    mount(h(outer, { id: 'outer' }, h(inner, { id: 'inner' }, h(RowMenu, { operations: ops, onRun: () => {}, ...props }))));

  it('closes when a dialog further out than the one it is in closes, or a popover around that dialog', () => {
    for (const [outer, type, extra] of [['dialog', 'close', {}], ['div', 'toggle', { newState: 'closed' }]] as const) {
      nested(outer, outer === 'dialog' ? 'div' : 'dialog');
      open();
      expect(menu()).not.toBeNull();
      fire(document.getElementById('outer')!, type, extra);
      expect(menu()).toBeNull();
      act(() => root!.unmount());
      container!.remove();
    }
  });

  it('closes when the dialog around its container closes', () => {
    const dialog = document.createElement('dialog');
    const inside = dialog.appendChild(document.createElement('div'));
    document.body.appendChild(dialog);
    mount(h(RowMenu, { operations: ops, onRun: () => {}, container: inside }));
    open();
    expect(inside.querySelector('[role=menu]')).not.toBeNull();
    fire(dialog, 'close');
    expect(menu()).toBeNull();
  });

  it('stays open when something else closes, opens, or sends its own "close" event', () => {
    const other = document.body.appendChild(document.createElement('dialog'));
    nested('div', 'div');
    open();
    fire(other, 'close');
    fire(document.getElementById('outer')!, 'toggle', { newState: 'open' });
    fire(document.getElementById('outer')!, 'close');
    expect(menu()).not.toBeNull();
  });

  it('closes with a dialog inside the shadow tree it is in', () => {
    const shadow = document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
    const dialog = shadow.appendChild(document.createElement('dialog'));
    const at = dialog.appendChild(document.createElement('div'));
    const r = createRoot(at);
    act(() => r.render(h(RowMenu, { operations: ops, onRun: () => {}, container: at })));
    click(at.querySelector('[data-role=more]'));
    expect(at.querySelector('[role=menu]')).not.toBeNull();
    fire(dialog, 'close');
    expect(at.querySelector('[role=menu]')).toBeNull();
    act(() => r.unmount());
  });

  it('closes, rather than stay open unseen, when its container leaves the page', () => {
    const [first, second] = [0, 1].map(() => document.body.appendChild(document.createElement('div')));
    const view = (at: HTMLElement) => h(RowMenu, { operations: ops, onRun: () => {}, container: at });
    mount(view(first!));
    open();
    first!.remove();
    act(() => root!.render(view(second!)));
    const trigger = document.querySelector('[data-role=more]')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('gives the focus back to a button outside the dialog that closed around its list', () => {
    const dialog = document.body.appendChild(document.createElement('dialog'));
    mount(h(RowMenu, { operations: ops, onRun: () => {}, container: dialog }));
    open();
    fire(dialog, 'close');
    expect(document.activeElement).toBe(document.querySelector('[data-role=more]'));
  });

  it('keeps the list and the focus where they are when `container` changes while it is open', () => {
    const [first, second] = [0, 1].map(() => document.body.appendChild(document.createElement('div')));
    const view = (at?: HTMLElement) => h(RowMenu, { operations: ops, onRun: () => {}, container: at });
    mount(view());
    for (const [before, after] of [[undefined, first], [first, second]] as const) {
      act(() => root!.render(view(before)));
      open();
      const entry = document.activeElement;
      act(() => root!.render(view(after)));
      expect(document.activeElement).toBe(entry);
      expect(menu()!.parentElement!.parentElement).toBe(before ?? document.body);
      key(entry!, 'Escape');
    }
    open();
    expect(menu()!.parentElement!.parentElement).toBe(second);
  });
});

describe('NameInput', () => {
  const setup = (props: Partial<React.ComponentProps<typeof NameInput>> = {}) => {
    const done: (string | null)[] = [];
    const c = mount(h(NameInput, { label: 'Playlist name', onDone: (n) => { done.push(n); }, ...props }));
    const input = c.querySelector('input')!;
    const type = (v: string) => act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(input, v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return { c, input, type, done };
  };

  it('Enter or the check keeps the trimmed name; Escape or the cross drops it', () => {
    const { c, input, type, done } = setup();
    type('  Road trip  ');
    act(() => { (c.querySelector('form') as HTMLFormElement).requestSubmit(); });
    expect(done).toEqual(['Road trip']);
    act(() => root!.unmount());
    const esc = setup();
    key(esc.input, 'Escape');
    expect(esc.done).toEqual([null]);
    act(() => root!.unmount());
    const cross = setup();
    click(cross.c.querySelector('[data-role=cancel]'));
    expect(cross.done).toEqual([null]);
  });

  it('keeps a name once: a repeated Enter does nothing until the name changes; dropping stays possible', async () => {
    const { c, input, type, done } = setup({ initial: 'Old' });
    const submit = () => act(() => { (c.querySelector('form') as HTMLFormElement).requestSubmit(); });
    submit();
    submit();
    expect(done).toEqual(['Old']);
    key(input, 'Escape'); // the host kept the field open (a name taken): it can still be dropped
    expect(done).toEqual(['Old', null]);
    type('New');
    submit();
    expect(done).toEqual(['Old', null, 'New']);
    // A save that fails can be tried again.
    act(() => root!.unmount());
    const tries: string[] = [];
    let fail = true;
    const again = mount(h(NameInput, { label: 'Name', initial: 'A', onDone: (n) => { tries.push(String(n)); return fail ? Promise.reject(new Error('no')) : undefined; } }));
    const form = () => act(() => { (again.querySelector('form') as HTMLFormElement).requestSubmit(); });
    form();
    form(); // still running: ignored
    await act(async () => { await Promise.resolve(); });
    fail = false;
    form();
    expect(tries).toEqual(['A', 'A']);
  });

  it('a save refused at once (a command failure) can be tried again with the same name', () => {
    const tries: string[] = [];
    const c = mount(h(NameInput, { label: 'Name', initial: 'Taken', onDone: (n) => { tries.push(String(n)); return { ok: false, error: { code: 'taken', message: 'taken' } }; } }));
    const submit = () => act(() => { (c.querySelector('form') as HTMLFormElement).requestSubmit(); });
    submit();
    submit();
    expect(tries).toEqual(['Taken', 'Taken']);
  });

  it('an empty name is not kept unless allowed; leaving the field saves nothing', () => {
    const { c, input, done } = setup({ initial: '' });
    expect((c.querySelector('[data-role=save]') as HTMLButtonElement).disabled).toBe(true);
    act(() => { input.blur(); });
    expect(done).toEqual([]);
    const second = setup({ initial: 'Old', allowEmpty: true });
    second.type('   ');
    act(() => { (second.c.querySelector('form') as HTMLFormElement).requestSubmit(); });
    expect(second.done).toEqual(['']);
  });

  it("an input method's Enter is not save, and Escape is the field's own", () => {
    const outer: string[] = [];
    const done: (string | null)[] = [];
    const c = mount(h('div', { onKeyDown: () => outer.push('outer') }, h(NameInput, { label: 'Name', onDone: (n) => { done.push(n); } })));
    const input = c.querySelector('input')!;
    const composing = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true });
    act(() => { input.dispatchEvent(composing); });
    expect(composing.defaultPrevented).toBe(true);
    expect(done).toEqual([]);
    key(input, 'Escape');
    expect(done).toEqual([null]);
    expect(outer).toEqual(['outer']); // the composing Enter bubbles; the Escape does not
  });
});

describe('RowMenu in a shadow tree', () => {
  const inShadow = () => {
    const outer = document.body.appendChild(document.createElement('dialog'));
    outer.setAttribute('open', '');
    const host = outer.appendChild(document.createElement('div'));
    const shadow = host.attachShadow({ mode: 'open' });
    const at = shadow.appendChild(document.createElement('div'));
    const r = createRoot(at);
    act(() => r.render(h(RowMenu, { operations: ops, onRun: () => {} })));
    return { outer, root: r, button: at.querySelector('[data-role=more]') as HTMLElement };
  };

  it('is mounted in the dialog around the shadow host, and closes with it', () => {
    const { outer, button, root: r } = inShadow();
    click(button);
    expect(menu()!.closest('dialog')).toBe(outer);
    act(() => { outer.dispatchEvent(new Event('close')); });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    act(() => r.unmount());
  });

  it('closes with a dialog that holds its button through a slot', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const shadow = host.attachShadow({ mode: 'open' });
    const dialog = shadow.appendChild(document.createElement('dialog'));
    dialog.setAttribute('open', '');
    dialog.appendChild(document.createElement('slot'));
    const at = host.appendChild(document.createElement('div'));
    const r = createRoot(at);
    act(() => r.render(h(RowMenu, { operations: ops, onRun: () => {} })));
    const button = at.querySelector('[data-role=more]')!;
    click(button);
    // In the light tree, where the page's styles reach, and still inside the dialog through the slot.
    expect(menu()!.getRootNode()).toBe(document);
    expect(at.contains(menu())).toBe(true);
    act(() => { dialog.dispatchEvent(new Event('close')); });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    act(() => r.unmount());
  });

  it('moves the focus with the arrows, and Escape closes it, in a `container` inside a shadow tree', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const shadow = host.attachShadow({ mode: 'open' });
    const at = shadow.appendChild(document.createElement('div'));
    mount(h(RowMenu, { operations: ops, onRun: () => {}, container: at }));
    const button = document.querySelector('[data-role=more]') as HTMLElement;
    click(button);
    const items = Array.from(shadow.querySelectorAll('[role=menuitem]'));
    expect(shadow.activeElement).toBe(items[0]);
    key(items[0]!, 'ArrowDown', { composed: true });
    key(items[1]!, 'ArrowDown', { composed: true });
    expect(shadow.activeElement).toBe(items[2]);
    act(() => { window.dispatchEvent(new Event('resize')); });
    key(items[2]!, 'Escape', { composed: true });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('keeps the focus from an outer trap when a field in a `container` in a shadow tree takes it at once (#74)', () => {
    for (const mode of ['open', 'closed'] as const) {
      const at = document.body.appendChild(document.createElement('div')).attachShadow({ mode }).appendChild(document.createElement('div'));
      const c = mount(h(RowMenu, { children: () => h('input', { autoFocus: true }), container: at }));
      const button = c.querySelector('[data-role=more]') as HTMLElement;
      button.focus();
      const seen: Element[] = [];
      const trap = (e: FocusEvent) => { seen.push(e.target as Element); };
      document.addEventListener('focusout', trap);
      click(button);
      document.removeEventListener('focusout', trap);
      expect((at.getRootNode() as ShadowRoot).activeElement, mode).toBe(at.querySelector('input'));
      expect(seen.includes(button), mode).toBe(false);
      act(() => root!.unmount());
      c.remove();
    }
  });

  it('... also when `onOpen` renders at once, and not when the focus goes to what is around the shadow tree (#74)', () => {
    const panel = document.body.appendChild(document.createElement('div'));
    panel.tabIndex = -1;
    const at = panel.appendChild(document.createElement('div')).attachShadow({ mode: 'closed' }).appendChild(document.createElement('div'));
    const Host = () => {
      const [, again] = React.useState(0);
      return h(RowMenu, { children: () => h('input', { autoFocus: true }), container: at, onOpen: () => flushSync(() => again(1)) });
    };
    const c = mount(h(Host));
    const button = c.querySelector('[data-role=more]') as HTMLElement;
    button.focus();
    const seen: Element[] = [];
    const trap = (e: FocusEvent) => { seen.push(e.target as Element); };
    document.addEventListener('focusout', trap);
    click(button);
    expect(at.querySelector('input')).not.toBeNull();
    expect(seen.includes(button)).toBe(false);
    act(() => button.focus());
    act(() => panel.focus());
    document.removeEventListener('focusout', trap);
    expect(seen.includes(button)).toBe(true);
    act(() => root!.unmount());
    c.remove();
  });

  it('closes once the page removes what its button is in, with no render after it (#74)', async () => {
    const inTree = document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'closed' }).appendChild(document.createElement('div'));
    for (const parent of [document.body, inTree]) {
      const around = parent.appendChild(document.createElement('div'));
      const r = createRoot(around.appendChild(document.createElement('div')));
      act(() => r.render(h(RowMenu, { operations: ops, onRun: () => {} })));
      const button = around.querySelector('[data-role=more]')!;
      click(button);
      expect(menu()).not.toBeNull();
      await act(async () => { parent.append(around); }); // moved, not removed
      expect(menu()).not.toBeNull();
      await act(async () => { around.remove(); });
      expect(menu()).toBeNull();
      expect(button.getAttribute('aria-expanded')).toBe('false');
      act(() => r.unmount());
    }
  });

  it('says it is closed once its `container` is removed, with no render after it', async () => {
    const at = document.body.appendChild(document.createElement('div'));
    mount(h(RowMenu, { operations: ops, onRun: () => {}, container: at }));
    const button = document.querySelector('[data-role=more]')!;
    click(button);
    await act(async () => { at.remove(); });
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps to a web component inside the list as one entry of it', () => {
    let inner: HTMLButtonElement | undefined;
    const widget = (node: HTMLElement | null) => {
      if (!node || node.shadowRoot) return;
      inner = node.attachShadow({ mode: 'open' }).appendChild(document.createElement('button'));
    };
    mount(h(RowMenu, { children: () => [h('div', { key: 'w', role: 'menuitem', tabIndex: 0, ref: widget }), h(MenuItem, { key: 'x' }, 'X')] }));
    const button = document.querySelector('[data-role=more]') as HTMLElement;
    click(button);
    act(() => inner!.focus());
    key(inner!, 'ArrowDown', { composed: true });
    expect(document.activeElement!.textContent).toBe('X');
    act(() => inner!.focus());
    const seen: string[] = [];
    const listen = () => seen.push('seen');
    document.addEventListener('keydown', listen, true);
    key(inner!, 'Escape', { composed: true });
    document.removeEventListener('keydown', listen, true);
    expect([seen, document.activeElement]).toEqual([[], button]);
  });

  it('does not mount the list in a web component around the button that has no slot for it', () => {
    const outer = document.body.appendChild(document.createElement('div'));
    const shadow = outer.attachShadow({ mode: 'open' });
    const dialog = shadow.appendChild(document.createElement('dialog'));
    dialog.setAttribute('open', '');
    dialog.appendChild(document.createElement('slot'));
    const row = outer.appendChild(document.createElement('div'));
    const at = row.attachShadow({ mode: 'open' }).appendChild(document.createElement('div'));
    const r = createRoot(at);
    act(() => r.render(h(RowMenu, { operations: ops, onRun: () => {} })));
    click(at.querySelector('[data-role=more]'));
    expect(dialog.querySelector('[role=menu]')).not.toBeNull();
    act(() => r.unmount());
  });

  it('keeps the list in the button’s own tree when the overlay is a component with no slot for it', () => {
    for (const slotName of [undefined, 'body']) {
      document.body.innerHTML = '';
      const pop = document.body.appendChild(document.createElement('div'));
      pop.setAttribute('open', '');
      const shadow = pop.attachShadow({ mode: 'open' });
      pop.matches = (selector: string) => selector.includes(':popover-open');
      let at: HTMLElement;
      if (slotName) {
        shadow.appendChild(document.createElement('slot')).name = slotName;
        const row = pop.appendChild(document.createElement('div'));
        row.slot = slotName;
        at = row.attachShadow({ mode: 'open' }).appendChild(document.createElement('div'));
      } else {
        at = shadow.appendChild(document.createElement('div'));
      }
      const r = createRoot(at);
      act(() => r.render(h(RowMenu, { operations: ops, onRun: () => {} })));
      click(at.querySelector('[data-role=more]'));
      expect(at.querySelector('[role=menu]')).not.toBeNull();
      act(() => r.unmount());
    }
  });

  it('does the same when the overlay’s shadow tree is closed (#74)', () => {
    const pop = document.body.appendChild(document.createElement('div'));
    pop.matches = (selector: string) => selector.includes(':popover-open');
    const at = pop.attachShadow({ mode: 'closed' }).appendChild(document.createElement('div'));
    const r = createRoot(at);
    act(() => r.render(h(RowMenu, { operations: ops, onRun: () => {} })));
    click(at.querySelector('[data-role=more]'));
    expect(pop.querySelector('[role=menu]')).toBeNull();
    expect(at.querySelector('[role=menu]')).not.toBeNull();
    act(() => r.unmount());
  });
});
