/** RowMenu and NameInput (i2mint/zodal#163): the row's "more" menu and a name typed in place. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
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
    key(menu()!, 'ArrowDown');
    expect(document.activeElement).toBe(items[1]);
    key(menu()!, 'End');
    expect(document.activeElement).toBe(items[2]);
    key(menu()!, 'ArrowDown');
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
    key(menu()!, 'ArrowDown');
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
    } finally {
      HTMLElement.prototype.getBoundingClientRect = proto;
    }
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
    key(input, 'Escape');
    click(c.querySelector('[data-role=cancel]'));
    expect(done).toEqual(['Road trip', null, null]);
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
