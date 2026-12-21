/**
 * Collection view components: the whole collection as a list of rows or a grid of cards,
 * grouped and collapsible, from a `ViewConfig` (`toViewConfig(collection, mode)` in `@zodal/ui`).
 *
 * - `ListItem` / `GridCard`: one item, its fields drawn by role (image, label, badges,
 *   secondary text) plus its item operations and a selection checkbox;
 * - `CollectionView`: every item, bucketed into groups whose header collapses and expands the
 *   group (when the config says the group is collapsible), and a toolbar with the collection
 *   operations (and the selection operations while something is selected).
 *
 * Collapse state: `collapsedGroups` / `expandedGroups` (from `ViewState`) set where groups
 * start; a header click toggles the group at once and reports it through `onToggleGroup`, so a
 * consumer can persist it (`ViewStateStore.toggleGroup`) and pass the new lists back.
 *
 * Feedback: every pressable here (operation buttons, an item with `onOpen`) uses `usePress`:
 * pressed at once on `pointerdown`, pending while the callback's promise is in flight, repeat
 * presses ignored. Return the promise from `onOperation`, `onCollectionOperation` and `onOpen`
 * (an app opening, a command dispatching) to get that.
 *
 * Plain HTML with Tailwind classes, like the other renderers here; swap in shadcn/ui
 * primitives (Card, Badge, Button, Checkbox, Collapsible) by wrapping or re-registering.
 */

import React from 'react';
import { groupItems } from '@zodal/ui';
import { usePress, PressIndicator, PRESS_CLASS } from '../press.js';
import type { ViewConfig as UiViewConfig, ViewFieldConfig, ViewOperationConfig } from '@zodal/ui';

/** What these renderers draw: a list or a grid. A kanban config (`toViewConfig(c, 'kanban')`) is not drawn here, so the type refuses it. */
export type ViewConfig = Extract<UiViewConfig, { kind: 'list' | 'grid' }>;
import { FEEDBACK_MS, operationKey, type OperationStatusSource } from '../action-feedback.js';

type Item = Record<string, unknown>;
const h = React.createElement;
const DASH = '—';

/** Draw one field value; return `null` or `undefined` to fall back to the default text. */
export type ValueRenderer = (value: unknown, field: ViewFieldConfig, item: Item) => React.ReactNode;

/** What every item component takes. */
export interface ItemViewProps {
  /** The item. */
  item: Item;
  /** The view config (`toViewConfig(collection, 'list' | 'grid')`). */
  config: ViewConfig;
  /** Is the item selected? */
  selected?: boolean;
  /** Called when the selection checkbox changes. Without it, no checkbox is drawn. */
  onSelect?: (id: string, selected: boolean, item: Item) => void;
  /**
   * Called when an operation button is clicked. Without it, no operation is drawn. Return the
   * work's promise (or command result): the button stays pending, and ignores presses, until it settles.
   */
  onOperation?: (operation: ViewOperationConfig, item: Item) => unknown;
  /**
   * A shared status of operations (`createOperationStatus()`, zodal#112): an operation run from
   * a palette or a hotkey shows pending on its button here, and the button ignores presses
   * meanwhile. The dispatcher writes it under `operationKey(op, itemId?)`. Default: each button
   * tracks only its own presses.
   */
  operationStatus?: OperationStatusSource;
  /** Override how a value is drawn (e.g. with a cell renderer from the registry). */
  renderValue?: ValueRenderer;
  /**
   * Called when the item itself (outside its buttons) is clicked or activated with Enter. Return
   * the promise of whatever opening takes (a fetch, a lazy route): the item shows it is opening.
   */
  onOpen?: (item: Item) => unknown;
  /** The Reorder mode's controls for this item (set by `CollectionView` when `reorder.active`). */
  reorderControls?: ItemReorder;
}

/** One item's Up/Down controls in Reorder mode (zodal#127). */
export interface ItemReorder {
  canUp: boolean;
  canDown: boolean;
  onMove: (direction: 'up' | 'down') => unknown;
  /** Focus this button after rendering (focus follows the moved item). */
  focus?: 'up' | 'down';
}

/** Where a collection's load is (`CollectionState.loadStatus` in `@zodal/ui`, zodal#111). */
export type ViewLoadStatus = 'idle' | 'first-load' | 'refreshing' | 'ready' | 'empty' | 'error';

/** The hand-order (Reorder) mode of a collection view (zodal#127). */
export interface ReorderOptions {
  /** Draw the Up/Down buttons (an explicit mode, so rows stay readable outside it). */
  active: boolean;
  /** Move an item one place; the host reorders (`moveUp`/`moveDown` from `@zodal/core`). */
  onMove: (id: string, direction: 'up' | 'down', item: Item) => unknown;
  /** The item just moved: focus follows it and the move is announced. */
  moved?: { id: string; direction: 'up' | 'down' };
}

/** What a view shows for its load (the same rule as `getLoadFeedback` in `@zodal/ui`). */
export function loadFeedbackOf(status: ViewLoadStatus | undefined, elapsedMs?: number): 'skeleton' | 'stale' | 'none' {
  if (status !== 'first-load' && status !== 'refreshing') return 'none';
  if (elapsedMs !== undefined && elapsedMs < FEEDBACK_MS.indicator) return 'none';
  return status === 'first-load' ? 'skeleton' : 'stale';
}

/** What the collection view takes. */
export interface CollectionViewProps extends Omit<ItemViewProps, 'item' | 'selected'> {
  /** The items to draw (already sorted and filtered). */
  items: readonly Item[];
  /** Ids of the collapsed groups (`ViewState.collapsedGroups`). */
  collapsedGroups?: readonly string[];
  /** Ids of the expanded groups (`ViewState.expandedGroups`); any other group follows `defaultState`. */
  expandedGroups?: readonly string[];
  /** Called when a group header is clicked; the group toggles either way. */
  onToggleGroup?: (groupId: string) => void;
  /** Ids of the selected items. */
  selectedIds?: readonly string[];
  /** Called for a collection or selection operation (`items`: the selected items, or none); return its promise, as for `onOperation`. */
  onCollectionOperation?: (operation: ViewOperationConfig, items: Item[]) => unknown;
  /** Header of the group of items with no value. Default: `'None'`. */
  emptyLabel?: string;
  /** Shown when there are no items. Default: `'No items'`. */
  emptyText?: string;
  /** `CollectionState.loadStatus`: `first-load` draws skeleton rows, `refreshing` keeps the items dimmed (zodal#111). */
  loadStatus?: ViewLoadStatus;
  /** Time since the load started; under `FEEDBACK_MS.indicator` nothing is shown. */
  loadElapsedMs?: number;
  /** Skeleton rows a first load draws. Default: 6. */
  skeletonCount?: number;
  /** Hand order: an explicit Reorder mode with Up/Down buttons (zodal#127). */
  reorder?: ReorderOptions;
}

/** The item's id, as a string. */
export function itemId(item: Item, config: UiViewConfig): string {
  return String(item[config.idField] ?? '');
}

// ============================================================================
// Values
// ============================================================================

function isContentRef(value: unknown): value is { _tag: 'ContentRef'; url?: string } {
  return typeof value === 'object' && value !== null && (value as { _tag?: unknown })._tag === 'ContentRef';
}

function textOf(value: unknown, field: ViewFieldConfig): string {
  if (value === null || value === undefined || value === '') return DASH;
  if (value instanceof Date) return value.toLocaleDateString();
  if (field.zodType === 'date' && typeof value === 'string') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toLocaleDateString();
  }
  if (field.zodType === 'boolean' || typeof value === 'boolean') return value ? '✓' : '✗';
  if (Array.isArray(value) || value instanceof Set) return [...value].map(String).join(', ');
  if (isContentRef(value)) return value.url ?? DASH;
  return String(value);
}

function Value({ item, field, renderValue }: { item: Item; field: ViewFieldConfig; renderValue?: ValueRenderer }) {
  const custom = renderValue?.(item[field.name], field, item);
  if (custom !== null && custom !== undefined) return h(React.Fragment, null, custom);
  const text = textOf(item[field.name], field);
  const max = field.truncate;
  if (max && text.length > max) return h('span', { title: text }, `${text.slice(0, max)}...`);
  return h('span', null, text);
}

function imageUrl(value: unknown): string | null {
  if (typeof value === 'string' && value) return value;
  if (isContentRef(value) && value.url) return value.url;
  return null;
}

const BADGE_CLASS = 'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium';

/** Badges: one per value (a tag list gives several); a boolean shows its label when true. */
function badges(item: Item, field: ViewFieldConfig): React.ReactElement[] {
  const value = item[field.name];
  if (value === null || value === undefined || value === '') return [];
  if (field.zodType === 'boolean' || typeof value === 'boolean') {
    return value
      ? [h('span', { key: field.name, className: BADGE_CLASS, 'data-field': field.name, 'data-variant': field.badge?.true ?? 'default' }, field.label)]
      : [];
  }
  const values = Array.isArray(value) || value instanceof Set ? [...value].map(String) : [String(value)];
  const labelOf = (v: string) => field.options?.find((o) => o.value === v)?.label ?? v;
  return values.map((v) =>
    h('span', { key: `${field.name}:${v}`, className: BADGE_CLASS, 'data-field': field.name, 'data-value': v, 'data-variant': field.badge?.[v] ?? 'default' }, labelOf(v)),
  );
}

// ============================================================================
// Pieces shared by a row and a card
// ============================================================================

type RunOperation = (op: ViewOperationConfig) => unknown;
/** Where a button's shared status lives; no `itemId` for collection and selection operations. */
type ButtonStatus = { source: OperationStatusSource; itemId?: string };

const statusFor = (source: OperationStatusSource | undefined, itemId?: string): ButtonStatus | undefined =>
  // An item with no id would share one key with every other such item: it keeps its own state.
  source && itemId !== '' ? { source, itemId } : undefined;

/** One operation button, with press feedback (its own pending state and double-tap guard). */
function OperationButton({ op, run, status }: { op: ViewOperationConfig; run: RunOperation; status?: ButtonStatus }) {
  const { props, state } = usePress(() => run(op), {
    stopPropagation: true,
    ...(status ? { status: { source: status.source, key: operationKey(op.name, status.itemId) } } : {}),
  });
  return h('button', {
    type: 'button',
    className: `${PRESS_CLASS} rounded-md px-2 py-1 text-sm ${op.variant === 'destructive' ? 'text-destructive hover:bg-destructive/10' : 'hover:bg-accent'}`,
    'data-operation': op.name,
    'data-variant': op.variant ?? 'default',
    'data-confirm': op.confirm ? 'true' : undefined,
    title: op.keyboardShortcut ? `${op.label} (${op.keyboardShortcut})` : undefined,
    ...props,
  }, op.label, h(PressIndicator, { show: state.indicator }));
}

function Operations({ ops, run, status, className = 'flex gap-1' }: { ops: ViewOperationConfig[]; run: RunOperation; status?: ButtonStatus; className?: string }) {
  if (ops.length === 0) return null;
  return h('div', { className, 'data-role': 'actions' }, ...ops.map((op) => h(OperationButton, { key: op.name, op, run, status })));
}

function labelText(item: Item, config: ViewConfig): string {
  const f = config.fields.label;
  const v = f ? item[f.name] : undefined;
  return v === null || v === undefined || v === '' ? itemId(item, config) : String(v);
}

function SelectBox({ item, config, selected = false, onSelect }: ItemViewProps) {
  if (!config.selection || !onSelect) return null;
  return h('input', {
    type: 'checkbox',
    className: 'h-4 w-4 accent-primary',
    checked: selected,
    'aria-label': `Select ${labelText(item, config)}`,
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onSelect(itemId(item, config), e.target.checked, item),
  });
}

function Image({ item, config, className }: { item: Item; config: ViewConfig; className: string }) {
  const f = config.fields.image;
  if (!f) return null;
  const url = imageUrl(item[f.name]);
  if (!url) return h('div', { className: `${className} bg-muted`, 'data-placeholder': 'true', 'aria-hidden': true });
  return h('img', { className: `${className} object-cover`, src: url, alt: labelText(item, config), loading: 'lazy' });
}

function Body(props: ItemViewProps) {
  const { item, config, renderValue } = props;
  const badgeNodes = config.fields.badges.flatMap((f) => badges(item, f));
  return h(React.Fragment, null,
    h('div', { className: 'font-medium leading-none', 'data-role': 'label' }, labelText(item, config)),
    badgeNodes.length ? h('div', { className: 'flex flex-wrap gap-1', 'data-role': 'badges' }, ...badgeNodes) : null,
    ...config.fields.secondary.map((f) =>
      h('div', { key: f.name, className: 'text-sm text-muted-foreground', 'data-field': f.name },
        h('span', null, `${f.label}: `),
        h(Value, { item, field: f, renderValue }),
      ),
    ),
  );
}

/**
 * The item root's attributes and its press feedback: id, selection, and, with `onOpen`, open on
 * click / Enter with the pressed / pending / guard of `usePress`. A hook: call it unconditionally.
 */
function useItemRoot({ item, config, selected, onOpen }: ItemViewProps) {
  const { props, state } = usePress(() => onOpen?.(item), { enterKey: true });
  const base = { 'data-id': itemId(item, config), 'aria-selected': selected ? true : undefined };
  return {
    rootProps: onOpen ? { ...base, tabIndex: 0, ...props } : base,
    pressClass: onOpen ? ` ${PRESS_CLASS} cursor-pointer` : '',
    indicator: onOpen ? h(PressIndicator, { show: state.indicator }) : null,
  };
}

// ============================================================================
// Item components
// ============================================================================

/** Up/Down at touch size, disabled (not hidden) at the ends; the focused one after a move. */
function ReorderButtons({ label, reorder }: { label: string; reorder: ItemReorder }) {
  const up = React.useRef<HTMLButtonElement>(null);
  const down = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (!reorder.focus) return;
    const wanted = reorder.focus === 'up' ? up.current : down.current;
    const other = reorder.focus === 'up' ? down.current : up.current;
    (wanted && !wanted.disabled ? wanted : other)?.focus();
  }, [reorder.focus]);
  const button = (direction: 'up' | 'down', ref: React.RefObject<HTMLButtonElement | null>, enabled: boolean) =>
    h('button', {
      ref,
      type: 'button',
      className: 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border disabled:opacity-35',
      'data-move': direction,
      'aria-label': `Move ${label} ${direction}`,
      disabled: !enabled,
      onClick: (e: React.MouseEvent) => {
        e.stopPropagation();
        void reorder.onMove(direction);
      },
    }, direction === 'up' ? '\u2191' : '\u2193');
  return h('div', { className: 'ml-auto flex gap-1', 'data-role': 'reorder' }, button('up', up, reorder.canUp), button('down', down, reorder.canDown));
}

/** One item as a list row: checkbox, thumbnail, label, badges, secondary text, operations. */
export function ListItem(props: ItemViewProps) {
  const { item, config, onOperation } = props;
  const { rootProps, pressClass, indicator } = useItemRoot(props);
  return h('li', { className: `flex items-center gap-3 border-b px-3 py-2${pressClass}`, 'data-role': 'list-item', ...rootProps },
    h(SelectBox, props),
    h(Image, { item, config, className: 'h-10 w-10 shrink-0 rounded' }),
    h('div', { className: 'flex min-w-0 flex-1 flex-col gap-1' }, h(Body, props)),
    indicator,
    onOperation ? h(Operations, { ops: config.operations.item, run: (op) => onOperation(op, item), status: statusFor(props.operationStatus, itemId(item, config)) }) : null,
    props.reorderControls ? h(ReorderButtons, { label: labelText(item, config), reorder: props.reorderControls }) : null,
  );
}

/** One item as a grid card: cover image, then label, badges, secondary text, operations. */
export function GridCard(props: ItemViewProps) {
  const { item, config, onOperation } = props;
  const { rootProps, pressClass, indicator } = useItemRoot(props);
  return h('article', { className: `flex flex-col overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm${pressClass}`, 'data-role': 'card', ...rootProps },
    h(Image, { item, config, className: 'aspect-video w-full' }),
    h('div', { className: 'flex flex-col gap-2 p-3' }, h(SelectBox, props), h(Body, props), indicator),
    onOperation ? h(Operations, { ops: config.operations.item, run: (op) => onOperation(op, item), status: statusFor(props.operationStatus, itemId(item, config)), className: 'flex gap-1 border-t p-2' }) : null,
    props.reorderControls ? h('div', { className: 'border-t p-2' }, h(ReorderButtons, { label: labelText(item, config), reorder: props.reorderControls })) : null,
  );
}

/** A placeholder in the final layout for a first load (zodal#111). */
function SkeletonItem({ config }: { config: ViewConfig }) {
  const bars = [h('div', { key: 'l', className: 'h-4 w-1/2 rounded bg-muted motion-safe:animate-pulse' })];
  for (let i = 0; i < Math.min(config.fields.secondary.length, 2); i++) {
    bars.push(h('div', { key: `s${i}`, className: 'h-3 w-4/5 rounded bg-muted motion-safe:animate-pulse' }));
  }
  return config.kind === 'grid'
    ? h('article', { className: 'flex flex-col gap-2 rounded-lg border p-3', 'data-role': 'skeleton', 'aria-hidden': true }, ...bars)
    : h('li', { className: 'flex flex-col gap-1 border-b px-3 py-2', 'data-role': 'skeleton', 'aria-hidden': true }, ...bars);
}

/** A collapsible group's header: a button with press feedback, like every pressable here. */
function GroupHeader({ expanded, controls, onToggle, children }: { expanded: boolean; controls: string; onToggle: () => void; children?: React.ReactNode }) {
  const { props } = usePress(onToggle);
  return h('button', {
    type: 'button',
    className: `${PRESS_CLASS} flex w-full items-center py-2 text-left text-sm font-semibold`,
    'data-role': 'group-header',
    'aria-expanded': expanded,
    'aria-controls': controls,
    ...props,
  }, children);
}

// ============================================================================
// The collection view
// ============================================================================

/**
 * The whole collection as a list or a grid (`config.kind`), grouped by `config.group`.
 *
 * @example
 * ```tsx
 * const view = toViewConfig(instruments, 'grid');
 * <CollectionView items={items} config={view}
 *   collapsedGroups={vs.collapsedGroups} expandedGroups={vs.expandedGroups}
 *   onToggleGroup={(id) => viewState.toggleGroup(id)}
 *   onOperation={(op, item) => run(op.name, item)} />
 * ```
 */
export function CollectionView(props: CollectionViewProps) {
  const { items, config, collapsedGroups, expandedGroups, onToggleGroup, selectedIds = [], onCollectionOperation, emptyLabel, emptyText = 'No items' } = props;
  // Toggles since the collapse props last changed: applied at once, dropped when new props arrive.
  const [toggled, setToggled] = React.useState<Record<string, boolean>>({});
  React.useEffect(() => setToggled({}), [collapsedGroups, expandedGroups]);
  const groupContentId = React.useId();

  const ItemComponent = config.kind === 'grid' ? GridCard : ListItem;
  const reorder = props.reorder?.active ? props.reorder : undefined;
  const order = reorder ? items.map((i) => itemId(i, config)) : [];
  const reorderFor = (item: Item): ItemReorder | undefined => {
    if (!reorder) return undefined;
    const id = itemId(item, config);
    const at = order.indexOf(id);
    const out: ItemReorder = { canUp: at > 0, canDown: at < order.length - 1, onMove: (d) => reorder.onMove(id, d, item) };
    if (reorder.moved?.id === id) out.focus = reorder.moved.direction;
    return out;
  };
  const drawItems = (list: readonly Item[], groupKey: string) => {
    const children = list.map((item) =>
      h(ItemComponent, {
        reorderControls: reorderFor(item),
        key: `${groupKey}/${itemId(item, config)}`,
        item,
        config,
        selected: selectedIds.includes(itemId(item, config)),
        onSelect: props.onSelect,
        onOperation: props.onOperation,
        operationStatus: props.operationStatus,
        renderValue: props.renderValue,
        onOpen: props.onOpen,
      }),
    );
    return config.kind === 'grid'
      ? h('div', { className: 'grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4', 'data-role': 'grid', role: 'list' }, ...children)
      : h('ul', { className: 'flex flex-col', 'data-role': 'list' }, ...children);
  };

  const selected = items.filter((i) => selectedIds.includes(itemId(i, config)));
  const toolbarOps = onCollectionOperation ? [...config.operations.collection, ...(selected.length ? config.operations.selection : [])] : [];
  const toolbar = onCollectionOperation && toolbarOps.length
    ? h(Operations, {
        ops: toolbarOps,
        className: 'flex gap-2 pb-2',
        status: statusFor(props.operationStatus),
        run: (op) => onCollectionOperation(op, config.operations.selection.includes(op) ? selected : []),
      })
    : null;

  const feedback = loadFeedbackOf(props.loadStatus, props.loadElapsedMs);
  let content: React.ReactNode;
  if (feedback === 'skeleton' && items.length === 0) {
    // Placeholders in the final layout, so nothing shifts when the items land.
    const rows = Array.from({ length: props.skeletonCount ?? 6 }, (_, i) => h(SkeletonItem, { key: i, config }));
    content = config.kind === 'grid'
      ? h('div', { className: 'grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-4', 'data-role': 'grid' }, ...rows)
      : h('ul', { className: 'flex flex-col', 'data-role': 'list' }, ...rows);
  } else if (items.length === 0) {
    content = h('p', { className: 'py-6 text-center text-sm text-muted-foreground', 'data-role': 'empty' }, emptyText);
  } else {
    const groups = groupItems(items, config.group, { collapsedGroups, expandedGroups, emptyLabel });
    content = groups.map((g, index) => {
      if (g.kind === 'all' || !config.group) return h(React.Fragment, { key: 'all' }, drawItems(g.items, 'all'));
      const collapsible = config.group.collapsible;
      const collapsed = collapsible && (toggled[g.id] ?? g.collapsed);
      const contentId = `${groupContentId}-${index}`;
      const title = [
        h('span', { key: 'label', 'data-role': 'group-label' }, g.label),
        h('span', { key: 'count', className: 'ml-2 text-xs text-muted-foreground', 'data-role': 'group-count' }, String(g.items.length)),
      ];
      const header = collapsible
        ? h(GroupHeader, {
            expanded: !collapsed,
            controls: contentId,
            onToggle: () => {
              setToggled((t) => ({ ...t, [g.id]: !collapsed }));
              onToggleGroup?.(g.id);
            },
          }, ...title)
        : h('div', { className: 'flex items-center py-2 text-sm font-semibold', 'data-role': 'group-header' }, ...title);
      return h('section', { key: g.id, 'data-group-id': g.id, 'data-group-kind': g.kind, 'data-collapsed': String(collapsed) },
        header,
        h('div', { id: contentId, hidden: collapsed }, drawItems(g.items, g.id)),
      );
    });
  }
  let announcement = '';
  if (reorder?.moved) {
    const at = order.indexOf(reorder.moved.id);
    const item = items[at];
    if (item) announcement = `Moved ${labelText(item, config)} to position ${at + 1} of ${order.length}`;
  }
  return h('div', {
    className: `flex flex-col gap-2${feedback === 'stale' ? ' opacity-60 transition-opacity' : ''}`,
    'data-role': 'collection-view',
    'data-kind': config.kind,
    ...(feedback !== 'none' ? { 'aria-busy': true, 'data-load': feedback } : {}),
    ...(reorder ? { 'data-reorder': 'true' } : {}),
  },
    toolbar,
    content,
    reorder ? h('div', { className: 'sr-only', role: 'status', 'aria-live': 'polite', 'data-role': 'reorder-status' }, announcement) : null,
  );
}
