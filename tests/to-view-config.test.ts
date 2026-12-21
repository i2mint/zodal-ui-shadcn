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
}));

describe('toViewConfig output renders directly', () => {
  for (const mode of ['list', 'grid'] as const) {
    it(mode, async () => {
      const config = toViewConfig(instruments as any, mode);
      const el = document.createElement('div');
      document.body.appendChild(el);
      const root = createRoot(el);
      const items = [{ id: '1', name: 'Oboe', maker: 'Loree' }, { id: '2', name: 'Viola', maker: 'Gliga' }];
      await act(async () => { root.render(React.createElement(CollectionView as any, { config, items })); });
      expect(el.textContent).toContain('Oboe');
      expect(el.textContent).toContain('Viola');
      await act(async () => root.unmount());
      el.remove();
    });
  }
});
