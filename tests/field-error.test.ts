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
      const message = host.querySelector('[data-role="field-error"]')!;
      expect(message.textContent).toBe('Too short');
      // Not a live region: a form with several errors does not announce them all at once (#50).
      expect(host.querySelector('[role="alert"]')).toBeNull();
      if (!isNote) {
        const control = host.querySelector('[aria-invalid="true"]')!;
        expect(control.getAttribute('aria-describedby')!.split(' ')).toContain(message.id);
      }
      const clean = draw(entry);
      expect(clean.querySelector('[data-role="field-error"]')).toBeNull();
      expect(clean.querySelector('[aria-invalid]')).toBeNull();
    });
  }
});

describe('ids inside fieldsets (#50)', () => {
  it('two fieldsets of one schema give their fields different ids, each pointing at its own message', () => {
    const fieldset = optionsFormRenderers.find((e) => /fieldset/i.test(e.name!))!;
    const config = { name: 'db', label: 'DB', fields: [{ name: 'db.host', label: 'Host', path: ['db', 'host'], zodType: 'string', type: 'text' }] };
    const one = (error?: string) => React.createElement(fieldset.renderer as React.ComponentType<any>, { field: { value: { host: '' }, onChange: () => {} }, config, error });
    const host = document.createElement('div');
    host.innerHTML = renderToStaticMarkup(React.createElement(React.Fragment, null, one(), one()));
    const inputs = [...host.querySelectorAll('input')];
    expect(inputs).toHaveLength(2);
    expect(inputs[0]!.id).not.toBe(inputs[1]!.id);
    for (const input of inputs) expect(host.querySelector(`label[for="${input.id}"]`)).not.toBeNull();
  });
});
