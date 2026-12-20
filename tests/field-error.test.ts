/** Every form renderer shows `error`: the control is aria-invalid and points at the message (#38). */
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { formRenderers, contentFormRenderers, optionsFormRenderers, focusFirstInvalid } from '../src/index.js';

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

  it('every form renderer under an idPrefix: its label points at its control, its control at its message', () => {
    for (const entry of all) {
      const host = document.createElement('div');
      const p = { ...props(entry.name!.split(' ')[0]!, 'Too short'), idPrefix: 'p-' };
      host.innerHTML = renderToStaticMarkup(React.createElement(entry.renderer as React.ComponentType<any>, p));
      for (const label of host.querySelectorAll('label[for]')) {
        expect(host.querySelector(`[id="${label.getAttribute('for')}"]`), `${entry.name}: label for=${label.getAttribute('for')}`).not.toBeNull();
      }
      const message = host.querySelector('[data-role="field-error"]')!;
      expect(message.id.startsWith('p-'), entry.name).toBe(true);
      const control = host.querySelector('[aria-invalid="true"]');
      if (control) {
        const ids = control.getAttribute('aria-describedby')!.split(' ');
        expect(ids, entry.name).toContain(message.id);
        for (const id of ids) expect(host.querySelector(`[id="${id}"]`), `${entry.name}: describedby ${id}`).not.toBeNull();
      }
    }
  });

  it('a fieldset with an error of its own can take focus', () => {
    const fieldset = optionsFormRenderers.find((e) => /fieldset/i.test(e.name!))!;
    const host = document.createElement('div');
    host.innerHTML = renderToStaticMarkup(React.createElement(fieldset.renderer as React.ComponentType<any>, { field: { value: {}, onChange: () => {} }, config: { name: 'pw', label: 'Passwords', fields: [] }, error: 'Passwords must match' }));
    expect(host.querySelector('fieldset')!.getAttribute('tabindex')).toBe('-1');
  });

  it('two fieldsets with errors each point at their own message', () => {
    const fieldset = optionsFormRenderers.find((e) => /fieldset/i.test(e.name!))!;
    const config = { name: 'db', label: 'DB', fields: [] };
    const one = () => React.createElement(fieldset.renderer as React.ComponentType<any>, { field: { value: {}, onChange: () => {} }, config, error: 'Bad' });
    const host = document.createElement('div');
    host.innerHTML = renderToStaticMarkup(React.createElement(React.Fragment, null, one(), one()));
    const ids = [...host.querySelectorAll('[data-role="field-error"]')].map((m) => m.id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe('focusFirstInvalid', () => {
  it('focuses the first invalid control and returns it, or null', () => {
    document.body.innerHTML = '<form><fieldset aria-invalid="true"></fieldset><input id="a"><input id="d" disabled aria-invalid="true"><input id="b" aria-invalid="true"><input id="c" aria-invalid="true"></form>';
    const form = document.querySelector('form')!;
    expect(focusFirstInvalid(form)?.id).toBe('b'); // a fieldset that cannot take focus, a disabled input: skipped
    expect(document.activeElement?.id).toBe('b');
    document.body.innerHTML = '<form><fieldset id="f" tabindex="-1" aria-invalid="true"></fieldset><input id="b" aria-invalid="true"></form>';
    expect(focusFirstInvalid(document.querySelector('form')!)?.id).toBe('f');
    document.body.innerHTML = '<form><input></form>';
    expect(focusFirstInvalid(document.querySelector('form')!)).toBeNull();
  });
});
