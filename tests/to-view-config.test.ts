/** CollectionView draws what `toViewConfig` (@zodal/ui) returns, with no hand-built config in between. */
import { describe, it, expect } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { z } from 'zod';
import { defineCollection } from '@zodal/core';
import { toViewConfig } from '@zodal/ui';
import { CollectionView } from '../src/index.js';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const instruments = defineCollection(z.object({
  id: z.string(),
  name: z.string(),
  maker: z.string().optional(),
  family: z.enum(['strings', 'winds']),
}));

describe('toViewConfig output renders directly', () => {
  for (const mode of ['list', 'grid'] as const) {
    it(mode, async () => {
      const config = toViewConfig(instruments as any, mode, { groupBy: 'family' });
      const el = document.createElement('div');
      document.body.appendChild(el);
      const root = createRoot(el);
      const items = [{ id: '1', name: 'Oboe', maker: 'Loree', family: 'winds' }, { id: '2', name: 'Viola', maker: 'Gliga', family: 'strings' }];
      await act(async () => { root.render(React.createElement(CollectionView as any, { config, items })); });
      expect(el.textContent).toContain('Oboe');
      expect(el.textContent).toContain('Viola');
      // grouped by the enum, in the vocabulary's order, with its labels
      expect(config.group?.field).toBe('family');
      const text = el.textContent!;
      expect(text.indexOf('Strings')).toBeGreaterThanOrEqual(0);
      expect(text.indexOf('Strings')).toBeLessThan(text.indexOf('Winds'));
      await act(async () => root.unmount());
      el.remove();
    });
  }
});
