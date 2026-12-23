import { describe, it, expect, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createShadcnRegistry } from '../src/index.js';
import type { ResolvedFieldAffordance } from '@zodal/core';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

function mount(zodType: string, initial: unknown, take = (next: unknown, _now: unknown): unknown => next) {
  const field = { zodType, editable: true, visible: true, title: 'N' } as unknown as ResolvedFieldAffordance;
  const Component = createShadcnRegistry().resolve(field, { mode: 'form' })!;
  const written: unknown[] = [];
  function Host() {
    const [value, setValue] = React.useState<unknown>(initial);
    return React.createElement(Component, {
      field: { value, onChange: (v: unknown) => { written.push(v); setValue((now) => take(v, now)); } },
      config: { name: 'n', label: 'N' } as any,
    });
  }
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(React.createElement(Host)));
  const input = container.querySelector('input')!;
  const type = (text: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return { input, type, written };
}

describe('an emptied field has no value', () => {
  it.each(['number', 'int', 'float'])('%s: not 0, which is a value of its own', (zodType) => {
    const { input, type, written } = mount(zodType, 5);
    type('');
    expect(input.value).toBe('');
    type('0');
    type('-1.5');
    type('-'); // no number yet: a number input says it is empty
    expect(written).toEqual([undefined, 0, -1.5, undefined]);
  });

  it('stays empty while it is typed in, also in a host that keeps the old value for no value', () => {
    const { input, type, written } = mount('number', 57, (next, now) => next ?? now);
    act(() => input.focus());
    type('');
    expect(input.value).toBe('');
    type('1.5');
    expect(input.value).toBe('1.5');
    type('');
    act(() => input.blur());
    expect(input.value).toBe('1.5'); // what the host has
    expect(written).toEqual([undefined, 1.5, undefined]);
  });

  it('date: not an Invalid Date', () => {
    const { input, type, written } = mount('date', new Date('2026-01-02'));
    type('');
    expect(input.value).toBe('');
    type('2026-03-04');
    expect(written).toEqual([undefined, new Date('2026-03-04')]);
  });
});
