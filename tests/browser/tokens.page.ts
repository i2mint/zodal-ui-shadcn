// The page the theme-token browser check loads (i2mint/zodal#165): the screens this package draws,
// side by side, so the check can read every element's colours under two token sets. The check also
// asks that every token the source's classes read is shown here, so a renderer that brings a new
// token needs a place on this page. Two scenes, one at a time (`window.__scene(name)`): 'screens',
// and 'fields' (field history, the row menu, the sliders, the options form, the cells and the filters).
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {
  CollectionView, OperationBar, SelectionBar, SelectionBanner, ViewSwitcher, TrashView, Sheet, IconButton,
  SelectAllCheckbox, RowCheckbox, formRenderers, contentFormRenderers, contentCellRenderers, ChipCell,
  cellRenderers, filterRenderers, optionsFormRenderers, FieldHistory, GhostSlider, GhostRangeSlider, linearScale, RowMenu, NameInput,
} from '../../src/index.js';
import type { FieldHistoryStore, RangeValue, ViewConfig } from '../../src/index.js';

const h = React.createElement;
const noop = () => undefined;
const ops = [
  { name: 'add', label: 'Add', icon: 'plus' },
  { name: 'share', label: 'Share' },
  { name: 'rename', label: 'Rename' },
  { name: 'export', label: 'Export' },
  { name: 'trash', label: 'Move to Trash', variant: 'destructive' },
];
const config = {
  kind: 'list',
  idField: 'id',
  fields: { label: { name: 'name', label: 'Name', zodType: 'string' }, badges: [], secondary: [] },
  selection: 'multi',
  operations: { item: [{ name: 'use', label: 'Use' }], selection: [], collection: [{ name: 'create', label: 'New' }] },
} as unknown as ViewConfig;
const grid = { ...config, kind: 'grid' } as unknown as ViewConfig;
const ref = { _tag: 'ContentRef', field: 'take', itemId: '1', mimeType: 'application/pdf', url: '/take.pdf', size: 2048 };
const form = (name: string) => {
  const entry = formRenderers.find((e) => e.name === name) ?? contentFormRenderers.find((e) => e.name === name);
  if (!entry) throw new Error(`no form renderer ${name}`);
  return entry.renderer as React.ComponentType<any>;
};
const field = (label: string, extra: object = {}) => ({ name: label.toLowerCase(), label, type: 'string', required: false, disabled: false, hidden: false, order: 0, zodType: 'string', ...extra });
const ContentCell = contentCellRenderers[0]!.renderer as React.ComponentType<any>;
const now = Date.parse('2026-12-01T00:00:00Z');
const day = 86_400_000;

function Screens() {
  return h('div', { className: 'flex flex-col gap-4 bg-background p-4 text-foreground' },
    h(ViewSwitcher, { views: [{ id: 'all', name: 'All', scope: 'system' }, { id: 'jazz', name: 'Jazz', scope: 'personal' }], activeId: 'jazz', modified: true, onSelect: noop, onSave: noop, onSaveAs: noop, onRevert: noop }),
    h(OperationBar, { operations: ops, onRun: noop, icons: (n: string) => (n === 'plus' ? '+' : undefined) }),
    h(SelectionBar, { count: 3, operations: ops.slice(0, 2), onRun: noop, onClose: noop }),
    h(SelectionBanner, { shown: 20, selectedShown: 20, totalMatching: 340, countChanged: true, onSelectAllMatching: noop, onClear: noop }),
    h('div', { className: 'flex gap-2' }, h(SelectAllCheckbox, { selectedShown: 1, shown: 2, onChange: noop }), h(RowCheckbox, { id: 'r1', checked: true, onChange: noop }), h(IconButton, { label: 'Settings', icon: '⚙', onPress: noop })),
    h(CollectionView, { items: [{ id: 'a', name: 'Synth' }, { id: 'b', name: 'Bass' }], config, onCollectionOperation: noop }),
    h(TrashView, { items: [{ id: 's1', name: 'Alpha', deletedAt: new Date(now - 2 * day).toISOString() }], retentionDays: 30, now: () => now, onRestore: noop, onPurge: noop, onEmptyTrash: noop }),
    h(CollectionView, { items: [{ id: 'g', name: 'Card' }], config: grid, onCollectionOperation: noop }),
    h('div', { className: 'flex flex-col gap-2', 'data-role': 'forms' },
      h(ContentCell, { value: ref, config: {}, row: {} }),
      h(form('FileUploadInput'), { field: { value: ref, onChange: noop }, config: field('Take', { zodType: 'object' }) }),
      h(form('CheckboxInput'), { field: { value: true, onChange: noop }, config: field('Done', { zodType: 'boolean' }), error: 'Required' }),
      h(form('TextInput'), { field: { value: 'x', onChange: noop }, config: field('Title', { helpText: 'Shown in lists' }), error: 'Too short' }),
      h(form('TagInput'), {
        field: { value: ['alpha'], onChange: noop },
        config: field('Tags', { type: 'tags', zodType: 'array', allowCreate: false, options: [{ value: 'alpha', label: 'alpha' }, { value: 'apple', label: 'apple' }] }),
        context: { mode: 'form' },
      }),
      h(ChipCell, { value: ['beta'], config: { name: 'tags', header: 'Tags' }, row: {} })),
    h(Sheet, { open: true, title: 'Filters', placement: 'side', onClose: noop }, h('p', null, 'Body')));
}

/** More entries than the list shows without its filter, one of them pinned; picking one is refused, so the list shows its error. */
const entries = Array.from({ length: 9 }, (_, i) => ({ id: `h${i}`, scope: 'notes', value: i ? `Verse ${i}` : 'Verse one\nand a second line', at: now - i * day, uses: 1, pinned: i === 1 }));
const history = {
  list: async () => entries, record: async () => { throw new Error('The store is full'); },
  remove: async () => {}, pin: async () => {}, clear: async () => entries, restore: async () => {},
} as FieldHistoryStore;
const rendererOf = (list: readonly { name: string; renderer: unknown }[], name: string) => {
  const entry = list.find((e) => e.name === name);
  if (!entry) throw new Error(`no renderer ${name}`);
  return entry.renderer as React.ComponentType<any>;
};
const CELLS: [string, unknown, object?][] = [
  ['TextCell', 'Synth'], ['NumberCell', 12], ['BooleanCell', true], ['DateCell', new Date(now)], ['CurrencyCell', 9.5], ['ArrayCell', ['a', 'b']],
  ['BadgeCell', 'draft', { meta: { badge: { draft: 'secondary' } } }], ['BadgeCell', 'live', { meta: { badge: { live: 'default' } } }], ['BadgeCell', 'gone', { meta: { badge: { gone: 'destructive' } } }],
];
const FILTERS: [string, unknown][] = [['TextFilter', 'x'], ['SelectFilter', 'a'], ['MultiSelectFilter', ['a']], ['RangeFilter', [1, 5]], ['RangeSliderFilter', [2, 8]], ['BooleanFilter', true], ['ChipFilter', ['a']]];

function Fields() {
  const ref = React.useRef<HTMLInputElement>(null);
  const [one, setOne] = React.useState(50); // the ghost shows once the thumb has moved
  const [range, setRange] = React.useState<RangeValue>([20, 80]);
  const child = (name: string, extra: object) => ({ ...field(name, extra), name: `store.${name.toLowerCase()}`, path: ['store', name.toLowerCase()] });
  // The sliders' own properties, pointed at the tokens as the README shows.
  return h('div', { className: 'flex flex-col gap-4 bg-background p-4 text-foreground', style: SLIDER_TOKENS },
    h('div', { className: 'relative' }, h('input', { ref, defaultValue: 'now', 'aria-label': 'Notes' }), h(FieldHistory, { history, config: { scope: 'notes', max: 50 }, label: 'Notes', value: 'now', onChange: noop, fieldRef: ref })),
    h('div', { className: 'flex gap-2' }, h(RowMenu, { label: 'More for Synth', operations: ops, onRun: noop }), h(NameInput, { label: 'Name', initial: 'Synth', onDone: noop })),
    h(GhostSlider, { value: one, min: 0, max: 100, step: 1, onValueChange: setOne, onValueCommit: noop }),
    h('div', { id: 'range' }, h(GhostRangeSlider, { value: range, scale: linearScale(0, 100), onValueChange: setRange, onValueCommit: noop })),
    h(rendererOf(optionsFormRenderers, 'FieldsetInput'), {
      field: { value: { token: 'stored' }, onChange: noop }, error: 'Pick a bucket',
      config: { ...field('Store', { type: 'fieldset', zodType: 'object', helpText: 'Where the files go' }), path: ['store'], fields: [child('Bucket', {}), child('Token', { type: 'password', secret: true, helpText: 'Never shown' }), child('Client', { type: 'code', suppliedInCode: true })] },
    }),
    h('div', { className: 'flex gap-2' }, CELLS.map(([name, value, config], i) => h('span', { key: i, 'data-role': name }, h(rendererOf(cellRenderers, name), { value, config: { name: 'c', header: 'C', meta: {}, ...config }, row: {} })))),
    h('div', { className: 'flex flex-col gap-2' }, FILTERS.map(([name, value]) => h('div', { key: name, 'data-role': name }, h(rendererOf(filterRenderers, name), {
      field: { value, onChange: noop },
      config: { name: name.toLowerCase(), label: name, filterType: 'select', zodType: 'string', bounds: { min: 0, max: 10 }, options: [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }] },
    })))));
}
const SLIDER_TOKENS = {
  '--zodal-range-fill': 'var(--primary)', '--zodal-range-thumb-border': 'var(--primary)', '--zodal-range-thumb': 'var(--background)',
  '--zodal-range-track': 'color-mix(in oklab, var(--muted-foreground) 30%, transparent)', '--zodal-range-tick': 'var(--muted-foreground)',
  '--zodal-slider-ghost-ring': 'var(--background)', '--zodal-slider-ghost-outline': 'var(--foreground)', '--zodal-slider-ghost-fill': 'var(--muted)',
} as React.CSSProperties;

const root = createRoot(document.getElementById('root')!);
const scenes = { screens: Screens, fields: Fields };
(window as any).__scene = (name: keyof typeof scenes) => flushSync(() => root.render(h(scenes[name], { key: name })));
(window as any).__scene('screens');
