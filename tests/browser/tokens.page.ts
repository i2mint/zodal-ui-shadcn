// The page the theme-token browser check loads (i2mint/zodal#165): the screens this package draws,
// side by side, so the check can read every element's colours under two token sets. The check also
// asks that every token the source's classes read is shown here, so a renderer that brings a new
// token needs a place on this page.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {
  CollectionView, OperationBar, SelectionBar, SelectionBanner, ViewSwitcher, TrashView, Sheet, IconButton,
  SelectAllCheckbox, RowCheckbox, formRenderers, contentFormRenderers, contentCellRenderers, ChipCell,
} from '../../src/index.js';
import type { ViewConfig } from '../../src/index.js';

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

function Page() {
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

flushSync(() => createRoot(document.getElementById('root')!).render(h(Page)));
