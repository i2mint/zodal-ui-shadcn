/**
 * Collection-screen primitives (i2mint/zodal-ui-shadcn#43): the frame around a generated table
 * or list that every phone app otherwise hand-writes: {@link IconButton}, {@link OperationBar},
 * {@link SelectionBar} and {@link Sheet}.
 *
 * Presentational, no `@zodal/core` runtime import. They ship no colours of their own: only
 * theme-token utility classes (`bg-background`, `text-muted-foreground`, `border`, ...), so a
 * shadcn / tweakcn theme applies with no mapping (the token contract of i2mint/zodal#165).
 * Every press goes through `usePress`, so each control shows its own pending state.
 */

import React from 'react';
import { createPortal } from 'react-dom';
import { usePress, PressIndicator, PRESS_CLASS } from '../press.js';
import { useTap, ConfirmButton } from './confirm-button.js';
import { RowMenu, type RowMenuProps } from './row-menu.js';
import { closeOnEscape, putOnTop } from './sheet-escape.js';
import { focusedElement, keepFocus } from './sheet-focus.js';
import { holdPage, listenToTouch } from './sheet-touch.js';

export { SWIPE_CLOSE_PX } from './sheet-touch.js';

const h = React.createElement;

/** Default number of operations an {@link OperationBar} keeps on the bar before the "more" menu. */
export const BAR_MAX = 3;
/** The viewport width (CSS px) under which an `auto` {@link Sheet} is a bottom sheet. */
export const NARROW_MAX_PX = 640;

export interface IconButtonProps {
  /**
   * The control's name. Required: it is the `aria-label`, the tooltip text on pointer devices
   * (hover and focus by keyboard, Escape dismisses it) and the visible text when `showLabel` is set.
   * Leaving it out is a type error, so an icon-only control cannot be created without a name.
   */
  label: string;
  /** The icon to draw (any React node; the host's icon set is its own choice). */
  icon: React.ReactNode;
  /** Run on press; return its promise and the button shows pending until it settles. */
  onPress: () => unknown;
  /** Show the label next to the icon (a labelled button) instead of the icon alone. */
  showLabel?: boolean;
  variant?: 'default' | 'destructive';
  disabled?: boolean;
  /** Keyboard shortcut, appended to the tooltip. */
  shortcut?: string;
  /** Extra classes. */
  className?: string;
  /** `data-role` attribute (hook for hosts and tests). */
  role?: string;
}

/** Whether the browser shows that `el` has the focus: not after a press, nor when a script gives it back after one. */
function isFocusShown(el: Element): boolean {
  try {
    return el.matches(':focus-visible');
  } catch { // a browser that lacks the selector
    return true;
  }
}

/** A button drawn as an icon, always named, with a tooltip and the shared press feedback. */
export function IconButton({ label, icon, onPress, showLabel = false, variant = 'default', disabled, shortcut, className = '', role = 'icon-button' }: IconButtonProps) {
  const { props, state } = usePress(onPress);
  const [tip, setTip] = React.useState(false);
  const tap = useTap();
  const tipId = React.useId();
  const tipText = shortcut ? `${label} (${shortcut})` : label;
  const tone = variant === 'destructive' ? 'text-destructive hover:bg-destructive/10' : 'hover:bg-accent';
  return h('span', { className: 'relative inline-flex', onMouseEnter: () => setTip(true), onMouseLeave: () => setTip(false) },
    h('button', {
      ...props, type: 'button', 'aria-label': label, 'aria-describedby': tip && !showLabel ? tipId : undefined,
      'aria-disabled': disabled || undefined, 'data-role': role, 'data-variant': variant, style: tap,
      className: `${PRESS_CLASS} inline-flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-md px-2 text-sm ${tone} ${disabled ? 'opacity-50' : ''} ${className}`,
      onClick: (e: React.MouseEvent) => (disabled ? e.preventDefault() : (props as any).onClick?.(e)),
      onFocus: (e: React.FocusEvent) => { if (isFocusShown(e.currentTarget)) setTip(true); }, onBlur: () => setTip(false),
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Escape') setTip(false); },
    }, icon, showLabel ? h('span', null, label) : null, h(PressIndicator, { show: state.indicator })),
    tip && !showLabel ? h('span', { id: tipId, role: 'tooltip', 'data-role': 'tooltip', className: 'pointer-events-none absolute left-1/2 top-full z-50 mt-1 -translate-x-1/2 whitespace-nowrap rounded-md border bg-background px-2 py-1 text-xs text-foreground shadow' }, tipText) : null);
}

/** One operation as the bar sees it (a structural subset of `ViewOperationConfig`). */
export interface BarOperation {
  name: string;
  label: string;
  icon?: string;
  variant?: 'default' | 'destructive' | 'ghost' | 'outline' | 'link' | string;
  /** `'menu'` sends it to the overflow menu, `'bar'` keeps it on the bar; unset: the first {@link BAR_MAX}. */
  placement?: 'bar' | 'menu';
  keyboardShortcut?: string;
  confirm?: unknown;
  /** How many of the selected items the operation applies to (a {@link SelectionBar}); default: all of them. */
  eligible?: number;
  /** The past participle for the refusal line ("added"). Default: the label in lower case. */
  past?: string;
  /** Why the others are refused, shown before the click ("no file"). */
  refusedReason?: string;
  /** Ask first, with the count ("Delete 12 songs?"), in a {@link SelectionBar}. Leave off when one Undo takes it back; `confirm` stays the host's. */
  confirmWithCount?: boolean;
}

/** An operation the selection bar must draw with its label: it asks first, or refuses some of the selection. */
function needsBulkUi(op: BarOperation, count: number): boolean {
  return op.confirmWithCount === true || (op.eligible ?? count) < count;
}

/** The refusal line: "3 of 12 can't be added: no file", or `null` when none are refused. */
export function refusalText(a: Pick<BarOperation, 'label' | 'eligible' | 'past' | 'refusedReason'>, count: number): string | null {
  const eligible = a.eligible ?? count;
  if (eligible >= count) return null;
  const refused = count - eligible;
  return `${refused} of ${count} can't be ${a.past ?? a.label.toLowerCase()}${a.refusedReason ? `: ${a.refusedReason}` : ''}`;
}

type Noun = { one: string; many: string };

function BulkButton({ op, count, onRun, noun }: { op: BarOperation; count: number; onRun: (op: BarOperation) => unknown; noun: Noun }) {
  const eligible = op.eligible ?? count;
  const refusal = refusalText(op, count);
  const refusalId = `refusal-${op.name}`;
  return h('span', { className: 'inline-flex flex-col', 'data-action': op.name },
    h(ConfirmButton, {
      label: op.label, role: 'action', run: () => onRun(op), disabled: eligible === 0,
      confirmText: op.confirmWithCount ? `${op.label} ${eligible} ${eligible === 1 ? noun.one : noun.many}?` : undefined,
      className: op.variant === 'destructive' ? 'text-destructive' : '', describedBy: refusal ? refusalId : undefined,
    }),
    refusal ? h('span', { id: refusalId, 'data-role': 'refusal', className: 'text-xs text-muted-foreground' }, refusal) : null);
}

/** Split operations into those on the bar and those in the menu. `placement` wins; the rest fill the bar up to `max`. */
export function splitOperations<T extends BarOperation>(ops: readonly T[], max: number = BAR_MAX): { bar: T[]; menu: T[] } {
  const bar: T[] = [];
  const menu: T[] = [];
  const pinned = ops.filter((o) => o.placement === 'bar').length;
  let room = Math.max(max, pinned) - pinned;
  for (const op of ops) {
    if (op.placement === 'bar') bar.push(op);
    else if (op.placement === 'menu') menu.push(op);
    else if (room > 0) { bar.push(op); room -= 1; }
    else menu.push(op);
  }
  return { bar, menu };
}

/** What a bar passes on to its "more" menu: where it is mounted and how it is stacked (see {@link RowMenuProps}), and its button's name. */
export type BarMenuProps = Pick<RowMenuProps, 'container' | 'zIndex' | 'label'>;

/** The bar's overflow menu: a {@link RowMenu} of named actions (what removes something goes last). Nothing without one. */
function MoreMenu({ items, onPick, menuProps }: { items: readonly { name: string; label: string; variant?: string }[]; onPick: (name: string) => unknown; menuProps?: BarMenuProps }) {
  // The icons stay on the bar: an entry is its label.
  const operations = items.map(({ name, label, variant }) => ({ name, label, variant }));
  return items.length === 0 ? null : h(RowMenu, { label: 'More actions', ...menuProps, operations, onRun: (op) => onPick(op.name) });
}

export interface OperationBarProps {
  operations: readonly BarOperation[];
  /**
   * Run an operation (the host handles confirmation / undo; see `confirm` on the operation). Report a
   * failure yourself: one picked from the "more" menu only marks its button `data-status="error"`.
   */
  onRun: (op: BarOperation) => unknown;
  /** Resolve an operation's `icon` name to a node (`undefined`: no icon, the label is drawn). Default: no icons. */
  icons?: (name: string) => React.ReactNode | undefined;
  /** How many operations stay on the bar before "more" (the split is a prop). Default {@link BAR_MAX}. */
  max?: number;
  /** Draw labels next to icons (when there is room). */
  showLabels?: boolean;
  /** For the "more" menu, e.g. a `container` inside a focus trap that takes outside presses. */
  menuProps?: BarMenuProps;
  className?: string;
}

/**
 * The collection's operations: the first few as icon buttons, the rest in a "more" menu.
 * A destructive operation is never an icon alone on the bar: it is drawn with its label.
 */
export function OperationBar({ operations, onRun, icons, max = BAR_MAX, showLabels = false, menuProps, className = 'flex items-center gap-1' }: OperationBarProps) {
  if (operations.length === 0) return null;
  const { bar, menu } = splitOperations(operations, max);
  return h('div', { role: 'toolbar', 'aria-label': 'Actions', 'data-zodal-operation-bar': '', className },
    bar.map((op) => {
      const icon = icons?.(op.icon ?? '');
      const destructive = op.variant === 'destructive';
      if (icon === undefined || icon === null) {
        return h(ConfirmButton, { key: op.name, label: op.label, role: 'operation', run: () => onRun(op), className: destructive ? 'text-destructive' : '' });
      }
      return h(IconButton, {
        key: op.name, label: op.label, icon, role: 'operation', onPress: () => onRun(op), shortcut: op.keyboardShortcut,
        variant: destructive ? 'destructive' : 'default', showLabel: showLabels || destructive,
      });
    }),
    h(MoreMenu, { items: menu, menuProps, onPick: (name) => onRun(operations.find((o) => o.name === name)!) }));
}

export interface SelectionBarProps {
  /** Selected count: "3 selected". Nothing renders at 0. */
  count: number;
  /** The selection's operations (first few on the bar, the rest in "more"). */
  operations: readonly BarOperation[];
  onRun: (op: BarOperation) => unknown;
  /** Clear the selection (the close button; none is drawn without it). */
  onClose?: () => void;
  /** Extra menu entries, e.g. "Select all", "Select all N matching". */
  selectAll?: readonly { name: string; label: string }[];
  onSelectAll?: (name: string) => unknown;
  icons?: OperationBarProps['icons'];
  max?: number;
  /** Words for a confirmation ("Delete 12 songs?"). */
  noun?: Noun;
  /** Draw every operation with its label (and refusal line), none as an icon or in the menu: the old `ActionBar`. */
  labelled?: boolean;
  /** For the "more" menu, as on {@link OperationBarProps}. */
  menuProps?: BarMenuProps;
}

/** The bar that replaces the {@link OperationBar} while items are selected: count, close, actions, select-all variants. */
export function SelectionBar({ count, operations, onRun, onClose, selectAll = [], onSelectAll, icons, max, noun = { one: 'item', many: 'items' }, labelled = false, menuProps }: SelectionBarProps) {
  if (count === 0) return null;
  // An operation that asks first or refuses part of the selection stays on the bar, drawn with its
  // label and its refusal line (a menu entry or an icon cannot show either); the rest split as before.
  const isPinned = (o: BarOperation) => labelled || needsBulkUi(o, count);
  const pinned = operations.filter(isPinned);
  const { bar, menu } = splitOperations(operations.filter((o) => !isPinned(o)), max);
  const menuItems = [...menu, ...selectAll.map((s) => ({ ...s, variant: 'default' }))];
  const pick = (name: string) => {
    const op = operations.find((o) => o.name === name);
    return op ? onRun(op) : onSelectAll?.(name);
  };
  return h('div', { role: 'toolbar', 'aria-label': 'Actions on the selection', 'data-zodal-selection-bar': '', className: 'flex flex-wrap items-start gap-1 rounded border bg-background px-2 py-1' },
    onClose ? h(IconButton, { label: 'Clear selection', icon: '✕', role: 'close', onPress: onClose }) : null,
    h('span', { 'data-role': 'count', className: 'mr-auto self-center text-sm font-medium' }, `${count} selected`),
    pinned.map((op) => h(BulkButton, { key: op.name, op, count, onRun, noun })),
    bar.map((op) => {
      const icon = icons?.(op.icon ?? '');
      const destructive = op.variant === 'destructive';
      return icon === undefined || icon === null
        ? h(ConfirmButton, { key: op.name, label: op.label, role: 'operation', run: () => onRun(op), className: destructive ? 'text-destructive' : '' })
        : h(IconButton, { key: op.name, label: op.label, icon, role: 'operation', onPress: () => onRun(op), variant: destructive ? 'destructive' : 'default', showLabel: destructive });
    }),
    h(MoreMenu, { items: menuItems, menuProps, onPick: pick }));
}

/** React 18 warns of a layout effect on a server, where there is none. */
const useBrowserLayoutEffect = typeof document === 'undefined' ? React.useEffect : React.useLayoutEffect;

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  /** The title (also the dialog's accessible name). */
  title: string;
  children?: React.ReactNode;
  /** `'auto'` (default): bottom sheet under {@link NARROW_MAX_PX}, side panel above. */
  placement?: 'auto' | 'bottom' | 'side';
  /** Where to mount it (default `document.body`, so it sits above any sticky bar). */
  container?: HTMLElement;
}

function useNarrow(): boolean {
  const query = `(max-width: ${NARROW_MAX_PX}px)`;
  const [narrow, setNarrow] = React.useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false));
  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [query]);
  return narrow;
}

type SheetRoot = React.RefObject<HTMLElement | null>;
let parentSheet: React.Context<SheetRoot | null> | undefined;
/** The sheet around, for one that is rendered in it. Made when a sheet needs it: React has no `createContext` where Server Components import this module. */
const getParentSheet = () => (parentSheet ??= React.createContext<SheetRoot | null>(null));

/** Stop `e` on its way through the components, which leads out of a portal; the page's own listeners still hear it. */
const stopInReact = (e: React.SyntheticEvent) => { e.isPropagationStopped = () => true; };
/** Tab goes on, and so does a key with a modifier (a command palette's Cmd+K). Not Escape: a list around that clears its selection with it would take it from the sheet. */
const stopOwnKey = (e: React.KeyboardEvent) => {
  if (e.key !== 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) stopInReact(e);
};

/**
 * A bottom sheet on narrow widths and a side panel on wide ones. Title and grabber; closes on a
 * scrim tap, a downward swipe from the panel's top (it follows the finger), or Escape (the sheet opened
 * last, unless something in it or over it takes the key with `preventDefault`); scrolls inside itself;
 * mounted in a portal so it renders above sticky bars. The page behind does not scroll while it is open, and a click
 * or a key in it is not one on the row or the card that it is rendered in. It takes the focus when it opens (a child with
 * `autoFocus` keeps it), Tab stays inside, and the focus goes back to what opened it, or to what a menu that it was
 * opened from gives it back to: so open it from a press, not from the focus of a field, which would open it again. What opened it is what had the focus then: Safari does not focus a button
 * that is pressed with a mouse, so there the button must focus itself first. A Tab that comes from the browser's
 * own bars may go to the page behind, until it reaches the sheet. Put the generated filter config inside it.
 */
export function Sheet({ open, onClose, title, children, placement = 'auto', container }: SheetProps) {
  const narrow = useNarrow();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const ParentSheet = getParentSheet();
  const parentRef = React.useContext(ParentSheet);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const headRef = React.useRef<HTMLDivElement>(null);
  const grabberRef = React.useRef<HTMLDivElement>(null);
  const close = React.useRef(onClose);
  const titleId = React.useId();
  // Read while rendering: a child with `autoFocus` has the focus before any effect runs.
  const opener = React.useMemo(() => (open ? focusedElement() : null), [open]);
  React.useEffect(() => (open && panelRef.current ? keepFocus(panelRef.current, opener) : undefined), [open, opener, container]);
  // Not again for a new `onClose` or `container`: the order of these calls says which sheet is on top.
  React.useEffect(() => (open ? putOnTop(rootRef, parentRef) : undefined), [open]);
  React.useEffect(() => (open ? closeOnEscape(rootRef, () => close.current()) : undefined), [open, container]);
  const bottom = placement === 'bottom' || (placement === 'auto' && narrow);
  React.useEffect(() => { close.current = onClose; });
  // Held in an effect, after a dialog of the host that closes as this opens has let go; let go in a layout effect, so
  // that one which opens as this closes finds the page as it was. A `Suspense` around it that hides and shows it again
  // runs the layout effects only: from there the page is held again, in an effect of the next render.
  const release = React.useRef<(() => void) | undefined>(undefined);
  const wasHeld = React.useRef(false);
  const [shows, holdAgain] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => { if (open && rootRef.current) release.current ??= holdPage(rootRef.current.ownerDocument); }, [open, shows, container]);
  useBrowserLayoutEffect(() => {
    if (wasHeld.current && open) holdAgain();
    return () => { wasHeld.current = !!release.current; release.current?.(); release.current = undefined; };
  }, [open, container]);
  React.useEffect(() => {
    if (!open || !rootRef.current || !panelRef.current) return;
    return listenToTouch({ root: rootRef.current, panel: panelRef.current, head: bottom ? headRef.current : null, grabber: grabberRef.current, onClose: () => close.current() });
  }, [open, bottom, container]);
  if (!open || typeof document === 'undefined') return null;
  const panel = h('div', {
    ref: panelRef, role: 'dialog', tabIndex: -1, 'aria-modal': true, 'aria-labelledby': titleId, 'data-zodal-sheet': bottom ? 'bottom' : 'side',
    className: `absolute flex flex-col bg-background text-foreground shadow-lg outline-none ${bottom ? 'inset-x-0 bottom-0 max-h-[85vh] rounded-t-xl border-t' : 'inset-y-0 right-0 w-96 max-w-full border-l'}`,
  },
    h('div', { ref: headRef },
      bottom ? h('div', { ref: grabberRef, 'data-role': 'grabber', className: 'flex touch-none justify-center py-2' }, h('span', { className: 'h-1 w-10 rounded-full bg-muted' })) : null,
      h('div', { className: 'flex items-center justify-between px-4 py-2' },
        h('h2', { id: titleId, className: 'text-base font-medium' }, title),
        h(IconButton, { label: 'Close', icon: '✕', role: 'close', onPress: onClose }))),
    h('div', { 'data-role': 'body', className: 'overflow-y-auto px-4 pb-4' }, children));
  /** On each side of the panel, a stop where `keepFocus` catches a Tab that leaves it. */
  const guard = () => h('span', { tabIndex: 0, 'data-role': 'focus-guard', className: 'pointer-events-none fixed outline-none' });
  return h(ParentSheet.Provider, { value: rootRef }, createPortal(
    h('div', { ref: rootRef, className: 'fixed inset-0 z-50', 'data-zodal-sheet-root': '', onClick: stopInReact, onKeyDown: stopOwnKey },
      h('div', { 'data-role': 'scrim', className: 'absolute inset-0 bg-foreground/40', onClick: onClose }),
      guard(), panel, guard()),
    container ?? document.body));
}
