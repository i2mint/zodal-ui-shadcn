/** Closed choices through the real generator: toFormConfig + formFieldAffordance (@zodal/ui) + the registry. */
import { describe, it, expect } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { z } from 'zod';
import { defineCollection } from '@zodal/core';
import { toFormConfig, formFieldAffordance } from '@zodal/ui';
import { createShadcnRegistry } from '../src/index.js';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const collection = defineCollection(z.object({
  id: z.string(),
  status: z.enum(['open', 'closed']),
  priority: z.union([z.literal(1), z.literal(2)]),
  flag: z.union([z.literal(true), z.literal(false)]),
  description: z.enum(['short', 'long']),
  tier: z.enum(['a', 'b']).optional(),
  label: z.string().meta({ choices: [{ value: 'x' }, { value: 'y' }] }),
  size: z.number().meta({ choices: [{ value: 1 }, { value: 2 }] }),
}));
const form = toFormConfig(collection as any, 'create');
const registry = createShadcnRegistry();
const fieldOf = (name: string) => {
  const config = form.find((f: any) => f.name === name)!;
  return { config, Field: registry.resolve(formFieldAffordance((collection as any).fieldAffordances[name], config), { mode: 'form' })! };
};
const nameOf = (name: string) => (fieldOf(name).Field as any).displayName ?? fieldOf(name).Field.name;

describe('closed choices reach SelectInput', () => {
  it.each(['status', 'priority', 'flag', 'description', 'tier', 'label', 'size'])('%s', (name) => {
    expect(nameOf(name)).toBe('SelectInput');
  });
});

describe('SelectInput shows the placeholder for a value that is not an option', () => {
  it('a numeric choice given the string \'2\' shows the placeholder, as optionKey documents', async () => {
    const { config, Field } = fieldOf('priority');
    const el = document.createElement('div');
    const root = createRoot(el);
    await act(async () => { root.render(React.createElement(Field, { field: { value: '2', onChange: () => {} }, config } as any)); });
    expect(el.querySelector('select')!.value).toBe('');
    await act(async () => root.unmount());
  });
});

describe('SelectInput writes back the schema type', () => {
  async function change(name: string, value: string, extra: object = {}) {
    const { config: base, Field } = fieldOf(name);
    const config = { ...base, ...extra };
    const written: unknown[] = [];
    const el = document.createElement('div');
    const root = createRoot(el);
    await act(async () => { root.render(React.createElement(Field, { field: { value: undefined, onChange: (v: unknown) => written.push(v) }, config } as any)); });
    const select = el.querySelector('select')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(select, value); select.dispatchEvent(new Event('change', { bubbles: true })); });
    await act(async () => root.unmount());
    return written;
  }
  it('a numeric choice stays a number', async () => expect(await change('priority', '2')).toEqual([2]));
  it('a boolean choice stays a boolean', async () => expect(await change('flag', 'true')).toEqual([true]));
  it('the placeholder clears an optional field to undefined', async () => expect(await change('tier', '')).toEqual([undefined]));
  it('the placeholder gives \'\' for a required field', async () => expect(await change('status', '', { required: true })).toEqual(['']));
});
