import { defineRendererSet } from '@zodal/ui';
import type { RendererEntry } from '@zodal/ui';
import { cellRenderers } from './renderers/cell-renderers.js';
import { formRenderers } from './renderers/form-renderers.js';
import { filterRenderers } from './renderers/filter-renderers.js';
import { optionsFormRenderers, setDefaultRegistryFactory } from './renderers/options-form-renderers.js';

/**
 * Options shared by every control of the set, each with a default (none yet; the first ones
 * would be things like a target size). Per-render state stays in `RendererContext`.
 */
export type ShadcnRegistryOptions = Record<string, never>;

/**
 * Create a RendererRegistry pre-loaded with all shadcn/ui renderers: a renderer set built with
 * `defineRendererSet` from `@zodal/ui`, so `createShadcnRegistry(options?)` takes keyword options
 * that all have defaults, refuses an unknown one by name, and exposes the resolved `options`.
 *
 * @example
 * ```typescript
 * const registry = createShadcnRegistry();
 * const Component = registry.resolve(field, { mode: 'cell' });
 * ```
 */
export const createShadcnRegistry = defineRendererSet<ShadcnRegistryOptions, React.ComponentType<any>>({
  defaults: {},
  entries: (): RendererEntry<React.ComponentType<any>>[] => [
    ...cellRenderers,
    ...formRenderers,
    ...optionsFormRenderers,
    ...filterRenderers,
  ],
});

setDefaultRegistryFactory(createShadcnRegistry);
