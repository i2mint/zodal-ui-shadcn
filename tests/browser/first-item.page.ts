// The page the first-item browser check loads (i2mint/zodal-ui-shadcn#43): a collection screen built
// as an app would, from a schema and this package's pieces: a title, the operation bar (the selection
// bar takes its place), the saved views, a filter button whose sheet holds the generated filters, and
// the generated list or grid. `__show(view, options)` draws one; `inlineFilters` is the layout the
// sheet is there to avoid.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { z } from 'zod';
import { defineCollection } from '@zodal/core';
import { toFilterConfig, toViewConfig } from '@zodal/ui';
import { CollectionView, IconButton, OperationBar, SelectionBar, Sheet, ViewSwitcher, createShadcnRegistry } from '../../src/index.js';

const h = React.createElement;
const noop = () => undefined;
const recordings = defineCollection(z.object({
  id: z.string(),
  name: z.string(),
  maker: z.string(),
  family: z.enum(['strings', 'winds', 'keys']),
  year: z.number().min(1900).max(2030),
  tags: z.array(z.string()),
  done: z.boolean(),
}));
const registry = createShadcnRegistry();
const families = ['strings', 'winds', 'keys'];
const items = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, name: `Recording ${i}`, maker: 'Loree', family: families[i % 3], year: 1990 + i, tags: ['live'], done: i % 2 === 0 }));
const operations = [
  { name: 'add', label: 'Add', icon: 'plus' }, { name: 'share', label: 'Share', icon: 'share' }, { name: 'export', label: 'Export' },
  { name: 'rename', label: 'Rename' }, { name: 'trash', label: 'Move to Trash', variant: 'destructive' as const },
];
const views = ['All', 'Live takes', 'To review', 'Strings only', 'Archive'].map((name, i) => ({ id: `v${i}`, name, scope: i ? 'personal' : 'system' }));

export interface Shown { selecting?: boolean; sheet?: boolean; grouped?: boolean; inlineFilters?: boolean; longName?: boolean; tallSheet?: boolean }

function Filters() {
  return h('div', { 'data-role': 'filters', className: 'flex flex-col gap-3' }, toFilterConfig(recordings).map((config) => {
    const Filter = registry.resolve(recordings.fieldAffordances[config.name]!, { mode: 'filter' }) as React.ComponentType<any> | null;
    return Filter && h(Filter, { key: config.name, field: { value: undefined, onChange: noop }, config });
  }));
}

/** Enough views for the switcher to be a menu, the one in use with a long name. */
const manyViews = Array.from({ length: 8 }, (_, i) => ({ id: `v${i}`, name: i === 1 ? 'Everything recorded live in the old hall before the renovation, by year' : `View ${i}`, scope: 'personal' }));

function Screen({ kind, selecting, sheet, grouped, inlineFilters, longName, tallSheet }: Shown & { kind: 'list' | 'grid' }) {
  const config = toViewConfig(recordings, kind, { groupBy: grouped ? 'family' : null });
  const icons = (name: string) => ({ plus: '+', share: '↗' })[name];
  return h('main', { className: 'flex flex-col gap-3 bg-background p-4 text-foreground' },
    h('header', { className: 'flex items-center justify-between gap-2' },
      h('h1', { className: 'text-xl font-semibold' }, 'Recordings'),
      selecting
        ? h(SelectionBar, { count: 2, operations: operations.slice(1), onRun: noop, onClose: noop, icons })
        : h(OperationBar, { operations, onRun: noop, icons })),
    h('div', { className: 'flex items-center justify-between gap-2' },
      h(ViewSwitcher, { views: longName ? manyViews : views, activeId: 'v1', onSelect: noop } as React.ComponentProps<typeof ViewSwitcher>),
      h(IconButton, { label: 'Filter', icon: '⚲', onPress: noop })),
    inlineFilters ? h(Filters) : null,
    h(CollectionView, { items, config, selectedIds: selecting ? ['r0', 'r1'] : [], onSelect: selecting ? noop : undefined }),
    h(Sheet, { open: !!sheet, title: 'Filters', onClose: noop }, h(Filters), tallSheet ? h('div', { style: { height: 2000 } }) : null));
}

const root = createRoot(document.getElementById('root')!);
(globalThis as unknown as { __show: (kind: 'list' | 'grid', shown?: Shown) => void }).__show = (kind, shown = {}) =>
  flushSync(() => root.render(h(Screen, { key: JSON.stringify([kind, shown]), kind, ...shown })));
