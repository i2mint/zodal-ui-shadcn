/**
 * A row's "more" menu and a name typed in place (i2mint/zodal#163): the two small things every
 * app that lists items writes for itself, and gets wrong in the same ways.
 *
 * {@link RowMenu}: the ⋯ button and the list of what can be done with one item.
 * - The list is mounted in a portal, fixed to the viewport and in the browser's top layer (the
 *   popover API), so no scrolling list, `transform` or `backdrop-filter` ancestor clips or moves it
 *   and no overlay covers it. In a browser without that API, `zIndex` puts it above the host's bars.
 * - It sits on a transparent full-screen backdrop: a press outside closes it and does nothing
 *   else, and a finger sliding over the backdrop cannot scroll the page behind. Scrolling never
 *   closes it (the list follows its button); the focus leaving it (Tab) does.
 * - Closing it (Escape, an entry, the backdrop) gives the focus back to the button, unless the
 *   entry moved the focus itself (a field, a dialog). Its Escape is its own: a list's Escape
 *   (clear the selection) does not also run, and a field inside the menu keeps its own Escape.
 * - It opens below the button, or above when there is no room; the side is chosen once per
 *   opening and kept while the list changes size (a sub-list), and the place is measured again.
 *   A list taller than the room scrolls inside itself; it never runs off the screen's edges.
 * - It works inside a modal dialog. A focus trap that listens on the document (Radix's `FocusScope`)
 *   does not see the focus going into the menu, so it does not pull it back; for the same reason a
 *   `focusin` / `focusout` listener on the document hears nothing of the menu (listen in the capture
 *   phase to hear it). Inside a modal native `<dialog>`, which makes the rest of the page inert,
 *   and inside an open popover, which a press elsewhere closes, the list is mounted in it. A trap that listens in the capture phase needs `container`: an element
 *   inside the trap.
 * - A dialog or popover around it that closes, however far out in its document or shadow tree, closes it too.
 * - One menu is open at a time; opening one closes the other.
 * - Presses give feedback (`usePress`); while an operation picked from it runs, the button shows
 *   it pending and does not open again (no second run by a double tap).
 * - `role="menu"` with `role="menuitem"` entries; the focus goes to the first entry, and the arrow
 *   keys, Home and End move through them.
 * - What removes something goes last, in the destructive colour, after a separator: never beside
 *   the item's primary action ({@link groupMenuOperations}).
 *
 * {@link NameInput}: a name typed in place (create or rename). Enter or the check keeps it, Escape
 * or the cross drops it (a phone has no Escape key), leaving the field saves nothing, an input
 * method's Enter (picking a candidate) is not "save", and an emptied field can mean "back to the
 * item's own name" (`allowEmpty`).
 *
 * Theme tokens only (`bg-popover`, `text-destructive`, `border`), no colours of their own.
 */

import React from 'react';
import { createPortal } from 'react-dom';
import { usePress, PRESS_CLASS } from '../press.js';
import { isCommandFailure } from '../action-feedback.js';

const h = React.createElement;

/** How far (CSS px) the list stays from the viewport's edge, and from its button. */
export const MENU_EDGE_PX = 8;
const GAP_PX = 4;
/** The least of the list kept on screen when its button is near (or past) the viewport's edge. */
const MIN_VISIBLE_PX = 44;
/** Default stacking order: the backdrop at this, the list one above (shadcn popovers use 50). */
export const MENU_Z_INDEX = 50;

/** One entry built from an operation (a structural subset of `ViewOperationConfig`). */
export interface RowMenuOperation {
  name: string;
  label: string;
  /** An icon name, drawn through the menu's `icons` resolver. */
  icon?: string;
  /** `'destructive'` puts it last, after a separator, in the destructive colour. */
  variant?: string;
  /** Shown but not pressable (with `disabledReason` as its description). */
  disabled?: boolean;
  disabledReason?: string;
}

/** The operations in menu order: the rest as given, then those that remove something. */
export function groupMenuOperations<T extends Pick<RowMenuOperation, 'variant'>>(ops: readonly T[]): { main: T[]; danger: T[] } {
  return { main: ops.filter((o) => o.variant !== 'destructive'), danger: ops.filter((o) => o.variant === 'destructive') };
}

export interface MenuItemProps {
  children?: React.ReactNode;
  onSelect?: () => unknown;
  /** `'destructive'`: drawn in the destructive colour (put it last, after a {@link MenuSeparator}). */
  variant?: 'default' | 'destructive';
  disabled?: boolean;
  /** Why it is disabled, read by assistive technology. */
  description?: string;
  icon?: React.ReactNode;
  /** The operation's name, as `data-operation` (a hook for hosts and tests). */
  operation?: string;
}

/** One entry of a {@link RowMenu} (a `menuitem` button, with press feedback and a double-tap guard). */
export function MenuItem({ children, onSelect, variant = 'default', disabled, description, icon, operation }: MenuItemProps) {
  const { props: press } = usePress(() => (disabled ? undefined : onSelect?.()));
  // focus-visible: the first entry gets the focus on opening, which a tap should not show as chosen.
  const tone = variant === 'destructive' ? 'text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10' : 'hover:bg-accent focus-visible:bg-accent';
  return h('button', {
    ...press, onPointerDown: disabled ? undefined : press.onPointerDown, type: 'button', role: 'menuitem', disabled, title: disabled ? description : undefined, 'aria-description': disabled ? description : undefined,
    'data-variant': variant, 'data-operation': operation,
    className: `${PRESS_CLASS} flex min-h-9 w-full shrink-0 items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none ${tone} disabled:opacity-50`,
  }, icon ?? null, children);
}

/** The space and hairline that set the removing entries apart from the rest. */
export function MenuSeparator() {
  return h('div', { role: 'separator', className: '-mx-1 my-1 h-px bg-border' });
}

type Place = { top?: number; bottom?: number; right: number; maxHeight?: number };

/** The node that holds another as the page is drawn: the slot it is put in, its parent, or a shadow root's host. */
const holderOf = (node: Node): Node | null | undefined =>
  (node as Element).assignedSlot ?? node.parentNode ?? (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? (node as ShadowRoot).host : null); // an `<a>` has a `host` too: a string

/** A node and all that holds it. (`closest` and `contains` stop at a shadow root and do not see a slot.) */
function* upFrom(node: Node | null | undefined): Generator<Node> {
  for (let at = node; at; at = holderOf(at)) yield at;
}

/** The document and every shadow tree around the nodes. */
const treesAround = (...nodes: Node[]): Set<Node> =>
  new Set([document, ...nodes.flatMap((node) => [...upFrom(node)].map((at) => at.getRootNode()))]);

const holds = (around: Node, node: Node): boolean => [...upFrom(node)].includes(around);

/** Whether `el` is the host of a shadow tree that `node` is in, at any depth (a closed one too). */
const isHostOf = (el: Element, node: Node): boolean =>
  [...upFrom(node)].some((at) => at.nodeType === Node.DOCUMENT_FRAGMENT_NODE && (at as ShadowRoot).host === el);

/**
 * The focused element as `node`'s own tree sees it: in a shadow tree, `document.activeElement` is
 * only the host, and what a web component focuses inside itself is that component to the tree around it.
 */
const activeIn = (node: Node | null): Element | null =>
  node ? ((node.getRootNode() as Document | ShadowRoot).activeElement ?? null) : null;

/** The entries a key can move to, in order. */
const entriesOf = (menu: HTMLElement | null): HTMLElement[] =>
  Array.from(menu?.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])') ?? []);

/** Arrow keys, Home and End move the focus through the entries (wrapping); a field inside keeps its own. */
function moveFocus(e: React.KeyboardEvent<HTMLElement>) {
  const step = ({ ArrowDown: 1, ArrowUp: -1, Home: 0, End: 0 } as Record<string, number>)[e.key];
  if (step === undefined || (e.target as Element).getAttribute?.('role') !== 'menuitem') return;
  const all = entriesOf(e.currentTarget);
  if (!all.length) return;
  e.preventDefault();
  const at = all.indexOf(activeIn(e.currentTarget) as HTMLElement);
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (at + step + all.length) % all.length;
  all[next]!.focus();
}

/** What the browser's own popover style sets, undone: the layer is only a place for the backdrop and the list. */
const LAYER_STYLE = { inset: '0', width: 'auto', height: 'auto', margin: '0', padding: '0', border: '0', background: 'none', color: 'inherit', overflow: 'visible' };

/**
 * Put the menu in the browser's top layer (the popover API), above any overlay whatever its
 * z-index, and out of reach of an ancestor's `transform` or `overflow`. Without the API it stays
 * where it is mounted, stacked by `zIndex`.
 */
function raise(layer: HTMLElement | null) {
  if (!layer?.isConnected || typeof layer.showPopover !== 'function') return; // in a detached `container` it would throw
  layer.setAttribute('popover', 'manual');
  Object.assign(layer.style, LAYER_STYLE);
  layer.showPopover();
}

/** Where a button's menu is mounted: in the modal dialog or open popover it is in (a press anywhere else is outside those), else `body`. */
function hostOf(button: HTMLElement | null): HTMLElement {
  const isOverlay = (element: Element): boolean => {
    try {
      return element.matches(':modal, :popover-open');
    } catch { // a browser that lacks one of the two selectors
      return element.matches('dialog[open]');
    }
  };
  let within: HTMLElement | undefined;
  // What was put in a slot on the way up: the list goes there, not into the component's shadow tree,
  // where the button's styles do not reach. It is inside the overlay all the same. Only a node of the
  // button's own tree counts: the host around a button has no slot to show a list put in it.
  let slotted: HTMLElement | undefined;
  // The hosts of the shadow trees that the button is in. A closed one is seen only from inside.
  const hosts = new Set<Node | undefined>();
  for (const node of upFrom(button)) {
    if (node.nodeType !== Node.ELEMENT_NODE) {
      hosts.add((node as ShadowRoot).host);
      continue;
    }
    if (isOverlay(node as Element)) {
      // A page in fullscreen is "modal" itself: its place is still `body`.
      within = node === document.documentElement ? undefined : (slotted ?? (node as HTMLElement));
      break;
    }
    if ((node as Element).assignedSlot && node.getRootNode() === button!.getRootNode()) slotted ??= node as HTMLElement;
  }
  // An overlay with a shadow tree of its own draws only what a slot takes: with nothing slotted on
  // the way, the list stays in the button's tree, at its top.
  if (within && (within.shadowRoot || hosts.has(within))) {
    let top = button!;
    while (top.parentElement && top.parentElement !== within) top = top.parentElement;
    return top;
  }
  return within ?? document.body;
}

/** The one menu open now: opening another closes it (a keyboard can reach a second button). */
let closeOpenMenu: (() => void) | null = null;

export interface RowMenuProps {
  /** The button's accessible name: name the item ("More for hum.wav"). Default "More". */
  label?: string;
  /** The entries, given `close` to call once one is chosen. Or give `operations`. */
  children?: (close: () => void) => React.ReactNode;
  /** Entries from the collection's item operations; the destructive ones go last, after a separator. */
  operations?: readonly RowMenuOperation[];
  /**
   * Run an operation picked from `operations` (the menu closes first). A promise keeps the button
   * pending until it settles; a rejection marks it `data-status="error"` (report the failure
   * yourself: the menu only shows that one happened).
   */
  onRun?: (op: RowMenuOperation) => unknown;
  /** Resolve an operation's `icon` name to a node. Default: no icons. */
  icons?: (name: string) => React.ReactNode | undefined;
  /** Called each time the menu opens (to reset what it shows). */
  onOpen?: () => void;
  /** The trigger's content. Default "⋯". */
  trigger?: React.ReactNode;
  /** Stacking order of the backdrop (the list is one above) where the browser has no popover API; with it, the menu is above everything. Default {@link MENU_Z_INDEX}. */
  zIndex?: number;
  /** Where to mount the list, read when the menu opens. Default `document.body`, or the modal `<dialog>` or open popover the button is in. */
  container?: HTMLElement;
  /** Classes of the trigger button. */
  className?: string;
}

/** A row's "more" menu: the ⋯ button and the list of what can be done with the item. */
export function RowMenu({
  label = 'More', children, operations, onRun, icons, onOpen, trigger = '⋯', zIndex = MENU_Z_INDEX, container, className = '',
}: RowMenuProps) {
  const [open, setOpen] = React.useState(false);
  /** Where the list is, chosen once per opening: one that moved to another place in the page would lose its focus and its layer. */
  const [mount, setMount] = React.useState<HTMLElement | null>(null);
  /** The same while the menu is open, for a listener that hears of the focus before the list is known. */
  const mounted = React.useRef<HTMLElement | null>(null);
  mounted.current = open ? mount : null;
  const [at, setAt] = React.useState<Place>({ right: 0 });
  const [running, setRunning] = React.useState<'idle' | 'pending' | 'error'>('idle');
  const button = React.useRef<HTMLButtonElement>(null);
  const menu = React.useRef<HTMLDivElement>(null);
  /** Close, and give the focus back to the button when it was in the menu (or nowhere). */
  const close = React.useCallback(() => {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    const lost = !active || active === document.body || !!menu.current?.contains(activeIn(menu.current));
    setOpen(false);
    if (lost && button.current?.isConnected) button.current.focus({ preventScroll: true });
  }, []);
  /** Close without touching the focus (another menu opened, the focus left, the page went away). */
  const dismiss = React.useCallback(() => setOpen(false), []);

  // Below the button; measured, above it when it would run off the bottom. The side is chosen
  // once per opening; the place is measured again whenever the list changes size, the window
  // resizes or anything scrolls (the list follows its button).
  React.useLayoutEffect(() => {
    const list = menu.current;
    const trig = button.current;
    if (!open || !list || !trig) return;
    raise(list.parentElement);
    let side: 'below' | 'above' | null = null;
    let last: Place | null = null;
    const place = () => {
      const r = trig.getBoundingClientRect();
      const box = list.getBoundingClientRect();
      const height = Math.max(box.height, list.scrollHeight); // its whole height, even when it scrolls
      const { innerWidth: vw, innerHeight: vh } = window;
      const right = Math.max(MENU_EDGE_PX, Math.min(vw - r.right, vw - MENU_EDGE_PX - box.width));
      const roomBelow = vh - MENU_EDGE_PX - (r.bottom + GAP_PX);
      const roomAbove = r.top - GAP_PX - MENU_EDGE_PX;
      // Where it fits; when it fits on neither side, the roomier one, scrolling inside.
      side ??= height <= roomBelow || (height > roomAbove && roomBelow >= roomAbove) ? 'below' : 'above';
      // Against its button, but never so near an edge that less than an entry shows.
      const clamp = (edge: number) => Math.max(MENU_EDGE_PX, Math.min(edge, vh - MENU_EDGE_PX - MIN_VISIBLE_PX));
      const next: Place = side === 'below'
        ? (({ top }) => ({ top, right, maxHeight: vh - MENU_EDGE_PX - top }))({ top: clamp(r.bottom + GAP_PX) })
        : (({ bottom }) => ({ bottom, right, maxHeight: vh - MENU_EDGE_PX - bottom }))({ bottom: clamp(vh - r.top + GAP_PX) });
      if (last && last.top === next.top && last.bottom === next.bottom && last.right === next.right && last.maxHeight === next.maxHeight) return;
      last = next;
      setAt(next);
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    watch?.observe(list);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      watch?.disconnect();
    };
  }, [open]);

  // A dialog or popover around the button or the list closes: so does the menu, which would stay
  // open unseen and take the next Escape. Neither event bubbles, so they are heard while captured.
  React.useEffect(() => {
    const trig = button.current;
    if (!open || !mount || !trig) return;
    const gone = (e: Event) => {
      const shut = e.type === 'close' ? (e.target as Element).tagName === 'DIALOG' : (e as ToggleEvent).newState === 'closed';
      const around = e.target as Node;
      if (shut && (holds(around, trig) || holds(around, mount))) close(); // the focus goes back to a button still seen
    };
    // neither event leaves a shadow tree, so each tree around the button and the list is heard too
    const roots = treesAround(trig, mount);
    const listen = (how: 'addEventListener' | 'removeEventListener') => {
      for (const root of roots) for (const type of ['close', 'toggle']) root[how](type, gone, true);
    };
    listen('addEventListener');
    return () => listen('removeEventListener');
  }, [open, mount, close]);

  // The element the list is in left the page (a `container` replaced or removed), or the button did:
  // the menu closes, rather than staying open where it cannot be seen, or over a page without its button.
  const isGone = (): boolean => !mount?.isConnected || !button.current?.isConnected;
  React.useEffect(() => {
    if (open && mount && isGone()) close();
  });
  // Removed by the page itself, with no render of ours after it.
  React.useEffect(() => {
    if (!open || !mount || typeof MutationObserver === 'undefined') return;
    const watch = new MutationObserver(() => { if (isGone()) close(); });
    for (const tree of treesAround(mount, button.current ?? mount)) watch.observe(tree, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [open, mount, close]);

  // A focus trap must not see the focus go from the button to the menu: it would pull it back. A
  // listener on the button itself, since React's own may sit on the same node as the trap's (`document`).
  React.useEffect(() => {
    const trig = button.current;
    // By its role, not the ref: a field with `autoFocus` takes the focus before React sets the ref.
    const keep = (e: FocusEvent) => {
      const next = e.relatedTarget as Element | null;
      // A menu inside a shadow tree is only that tree's host from out here. By its place, not the ref, for
      // the same reason; and by the trees, not `shadowRoot`, which a closed one does not give.
      const shadowed = !!next && !!mounted.current && isHostOf(next, mounted.current);
      if (shadowed || next?.closest?.('[data-role=menu]')) e.stopPropagation();
    };
    trig?.addEventListener('focusout', keep);
    return () => trig?.removeEventListener('focusout', keep);
  }, []);

  // Opened: any other menu closes, and the focus goes to the first entry (once per opening), unless
  // the menu's own content took it already (a name field).
  React.useEffect(() => {
    if (!open) return;
    closeOpenMenu?.();
    closeOpenMenu = dismiss;
    if (!menu.current?.contains(activeIn(menu.current))) {
      // From the button, whose blur into the menu is kept from a focus trap (Safari does not focus a pressed button).
      button.current?.focus({ preventScroll: true });
      entriesOf(menu.current)[0]?.focus({ preventScroll: true });
    }
    return () => {
      if (closeOpenMenu === dismiss) closeOpenMenu = null;
    };
  }, [open, dismiss]);

  // An Escape pressed while nothing has the focus (after a press on the page) is the menu's too,
  // taken before the page's own listeners; leaving the page closes it.
  React.useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      const path = e.composedPath(); // `e.target` is only a shadow tree's host
      const origin = path[0] as Node;
      const nowhere = origin === document.body || origin === document.documentElement || origin === document;
      // In the menu, taken here too (before a modal dialog's own capture listener would close the
      // dialog), except in a field, whose Escape is its own. `seen` is the target as the menu's tree has it.
      const tree = menu.current?.getRootNode();
      const seen = path.find((node) => (node as Node).getRootNode?.() === tree) as Element | undefined;
      const inMenu = !!menu.current && path.includes(menu.current) && !seen?.closest?.('input, textarea, select, [contenteditable]');
      if (e.key !== 'Escape' || e.defaultPrevented || !(nowhere || inMenu || origin === button.current)) return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', esc, true);
    window.addEventListener('pagehide', dismiss);
    return () => {
      window.removeEventListener('keydown', esc, true);
      window.removeEventListener('pagehide', dismiss);
    };
  }, [open, close, dismiss]);

  /** Run a picked operation: the button shows it pending, and a failure, until the next one. */
  const run = (op: RowMenuOperation) => {
    close();
    let out: unknown;
    try {
      out = onRun?.(op);
    } catch {
      setRunning('error');
      return;
    }
    const settle = (value: unknown) => setRunning(isCommandFailure(value) ? 'error' : 'idle');
    if (!out || typeof (out as PromiseLike<unknown>).then !== 'function') {
      settle(out);
      return;
    }
    setRunning('pending');
    (out as PromiseLike<unknown>).then(settle, () => setRunning('error'));
  };
  const pending = running === 'pending';
  const { props: press } = usePress(() => {
    if (pending) return;
    if (!open) {
      setRunning((r) => (r === 'error' ? 'idle' : r));
      setMount(container ?? hostOf(button.current));
      onOpen?.();
    }
    setOpen((o) => !o);
  }, { stopPropagation: true }); // the row's own click (open, select) is not this one

  const entries = (): React.ReactNode => {
    if (children) return children(close);
    const { main, danger } = groupMenuOperations(operations ?? []);
    const item = (op: RowMenuOperation) => h(MenuItem, {
      key: op.name, operation: op.name, variant: op.variant === 'destructive' ? 'destructive' : 'default', disabled: op.disabled, description: op.disabledReason,
      icon: op.icon ? icons?.(op.icon) : undefined,
      onSelect: () => run(op),
    }, op.label);
    return [...main.map(item), main.length && danger.length ? h(MenuSeparator, { key: '\u0000separator' }) : null, ...danger.map(item)];
  };

  // A portal does not stop React's bubbling: presses in the menu are kept from the row around it
  // (its click, its long press, its select tap), and so are presses on the button.
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  // Keys and focus too: a row that opens on Enter or deletes on Delete must not see the menu's.
  // A key with a modifier still reaches the page (a command palette's Cmd+K).
  const ownKey = (e: React.KeyboardEvent) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation(); };
  const own = { onPointerDown: stop, onContextMenu: stop, onClick: stop, onKeyDown: ownKey, onFocus: stop, onBlur: stop };
  /** The menu's keys: Escape closes it (unless a field inside took it first), arrows move. */
  const keys = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') {
      if (e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation(); // not the list's Escape too
      close();
      return;
    }
    if (e.key === 'Tab') {
      close(); // the focus goes back to the button, and the browser's Tab moves on from there
      return;
    }
    moveFocus(e);
  };
  /** The focus moving to something outside the menu (Tab) closes it; a press on the backdrop is handled there. */
  const leave = (e: React.FocusEvent<HTMLElement>) => {
    const next = e.relatedTarget as Node | null;
    if (next && !menu.current?.contains(next) && next !== button.current) dismiss();
  };
  return h('span', { className: 'relative inline-flex', 'data-zodal-row-menu': '' },
    h('button', {
      ...press,
      ref: button, type: 'button', 'aria-label': label, 'aria-haspopup': 'menu', 'aria-expanded': open, 'data-role': 'more',
      'data-pending': pending ? '' : undefined, 'aria-busy': pending || undefined, 'aria-disabled': pending || undefined,
      'data-status': running === 'error' ? 'error' : undefined,
      className: `${PRESS_CLASS} inline-flex min-h-9 min-w-9 items-center justify-center rounded-md hover:bg-accent ${open ? 'bg-accent' : ''} ${className}`,
      onPointerDown: (e: React.PointerEvent) => { e.stopPropagation(); if (!pending) press.onPointerDown(e); }, // not the row's long press
      onContextMenu: stop,
      // Its keys are not the row's (Enter opens this menu, not the row; Delete is not the row's
      // delete); Escape and Tab go on as usual, and so does a key with a modifier.
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key !== 'Escape' && e.key !== 'Tab') ownKey(e); },
    }, trigger),
    open && mount ? createPortal(
      h('div', own,
        h('div', { 'aria-hidden': true, 'data-role': 'menu-backdrop', onClick: close, className: 'fixed inset-0 touch-none overscroll-contain', style: { zIndex, pointerEvents: 'auto' } }),
        h('div', {
          ref: menu, role: 'menu', 'data-role': 'menu', 'aria-label': label, onKeyDown: keys, onBlur: leave,
          className: 'fixed flex w-56 flex-col overflow-y-auto overscroll-contain rounded-md border bg-popover p-1 text-popover-foreground shadow-md',
          style: { ...at, zIndex: zIndex + 1, pointerEvents: 'auto' }, // a modal dialog sets body{pointer-events:none}
        }, entries())),
      mount) : null);
}

export interface NameInputProps {
  /** The field's accessible name ("Playlist name"). */
  label: string;
  /** The name kept (trimmed), or `null` when dropped. `''` only with `allowEmpty`. */
  onDone: (name: string | null) => unknown;
  /** The current name, for a rename (selected on focus). */
  initial?: string;
  placeholder?: string;
  maxLength?: number;
  /** An emptied field is an answer: back to the item's own name (say which in the placeholder). */
  allowEmpty?: boolean;
  /** The buttons' names. Defaults "Save name" and "Cancel". */
  saveLabel?: string;
  cancelLabel?: string;
  /** The buttons' content. Defaults "✓" and "✕". */
  saveIcon?: React.ReactNode;
  cancelIcon?: React.ReactNode;
  className?: string;
}

/** A name typed in place (create or rename): a draft until kept or dropped, never saved per keystroke. */
export function NameInput({
  label, onDone, initial = '', placeholder = 'Name', maxLength = 120, allowEmpty = false,
  saveLabel = 'Save name', cancelLabel = 'Cancel', saveIcon = '✓', cancelIcon = '✕', className = 'flex items-center gap-1.5',
}: NameInputProps) {
  const [value, setValue] = React.useState(initial);
  const name = value.trim();
  // Nothing while a returned promise runs; a name already kept is not kept again until it changes
  // (a repeated Enter). Dropping is always possible otherwise (the host may keep the field open).
  const pending = React.useRef(false);
  const kept = React.useRef<string | null>(null);
  const answer = (result: string | null) => {
    if (pending.current || (result !== null && kept.current === result)) return;
    kept.current = result;
    let out: unknown;
    try {
      out = onDone(result);
    } catch (error) {
      kept.current = null; // not kept: the same name can be tried again
      throw error;
    }
    if (isCommandFailure(out)) kept.current = null;
    if (out && typeof (out as PromiseLike<unknown>).then === 'function') {
      pending.current = true;
      (out as PromiseLike<unknown>).then(
        (value) => { pending.current = false; if (isCommandFailure(value)) kept.current = null; },
        () => { pending.current = false; kept.current = null; }, // a failed save can be tried again
      );
    }
  };
  const keep = () => {
    if (name || allowEmpty) answer(name);
  };
  return h('form', {
    className, 'data-zodal-name-input': '',
    onSubmit: (e: React.FormEvent) => { e.preventDefault(); keep(); },
  },
    h('input', {
      autoFocus: true, value, maxLength, enterKeyHint: 'done', placeholder, 'aria-label': label,
      className: 'min-w-0 flex-1 rounded-md border bg-background px-2.5 py-1.5 text-base outline-none focus:ring-2 focus:ring-ring sm:text-sm',
      onFocus: (e: React.FocusEvent<HTMLInputElement>) => { if (initial) e.target.select(); }, // a rename starts with the old name selected
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => { kept.current = null; setValue(e.target.value); },
      onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation(); // this Escape is the field's (a list keeps its selection, a sheet stays open)
          answer(null);
        } else if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) {
          e.preventDefault(); // an input method's Enter picks its candidate: it is not "save"
        }
      },
    }),
    h('button', {
      type: 'submit', 'aria-label': saveLabel, disabled: !name && !allowEmpty, 'data-role': 'save',
      className: 'inline-flex min-h-9 min-w-9 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-30',
    }, saveIcon),
    h('button', {
      type: 'button', 'aria-label': cancelLabel, 'data-role': 'cancel', onClick: () => answer(null),
      className: 'inline-flex min-h-9 min-w-9 items-center justify-center rounded-md hover:bg-accent',
    }, cancelIcon));
}
