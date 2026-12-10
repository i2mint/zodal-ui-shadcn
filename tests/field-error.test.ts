/** Every form renderer shows `error`: the control is aria-invalid and points at the message (#38). */
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { formRenderers, contentFormRenderers, optionsFormRenderers } from '../src/index.js';

const all = [...formRenderers, ...contentFormRenderers, ...optionsFormRenderers];
const values: Record<string, unknown> = { NumberInput: 1, SliderInput: 1, DateInput: new Date(0), TagInput: ['a'], BigIntInput: 1n };
const props = (name: string, error?: string) => ({
  field: { value: values[name], onChange: () => {} },
  config: { name: 'x', label: 'X', helpText: 'help' },
  error,
});
const draw = (entry: (typeof all)[number], error?: string) => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(React.createElement(entry.renderer as React.ComponentType<any>, props(entry.name!.split(' ')[0]!, error)));
  return host;
};

describe('form renderers show FieldRenderProps.error', () => {
  for (const entry of all) {
    const isNote = /code/i.test(entry.name!);
    it(entry.name!, () => {
      const host = draw(entry, 'Too short');
      const message = host.querySelector('[role="alert"]')!;
      expect(message.textContent).toBe('Too short');
      if (!isNote) {
        const control = host.querySelector('[aria-invalid="true"]')!;
        expect(control.getAttribute('aria-describedby')!.split(' ')).toContain(message.id);
      }
      const clean = draw(entry);
      expect(clean.querySelector('[role="alert"]')).toBeNull();
      expect(clean.querySelector('[aria-invalid]')).toBeNull();
    });
  }
});
