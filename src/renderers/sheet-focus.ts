/**
 * Where the keyboard goes while a `Sheet` is open (i2mint/zodal-ui-shadcn#79): the focus goes into it,
 * Tab stays inside, and the focus goes back to what opened it.
 *
 * The browser decides where Tab goes; what is caught is only the way out, at a guard before and after the
 * panel or on the page behind ({@link keepFocus}). So which control comes next has to be known only at the two
 * ends ({@link wrapFocus}). What the host focuses itself is meant (but not what a menu or dialog that the sheet was
 * opened from focuses as it goes away), and so is Tab from there; a dialog or a menu above the sheet keeps its own
 * focus. A Tab from the browser's own bars is not seen: it may go through the page behind until it comes to a guard.
 */
import { activeIn, holds, isHostOf, upFrom } from './dom-trees.js';

/** The scrim and the panel of a sheet. */
const SHEET = '[data-zodal-sheet-root]';

/** What may be above the sheet: it has the focus for itself. */
const ABOVE = `dialog, [popover], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=status], [role=alert], [aria-live], ${SHEET}`;

const CONTROLS = 'a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable], [tabindex]';

/** The focused element, also inside web components. */
export function focusedElement(): HTMLElement | null {
  let el = typeof document === 'undefined' ? null : document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el as HTMLElement | null;
}

/** Whether Tab stops at `el`: of a group of radio buttons it does so at the chosen one only. */
function isTabStop(el: HTMLElement, controls: HTMLElement[]): boolean {
  const { type, name, form, checked } = el as HTMLInputElement;
  const isPassed = type === 'radio' && !checked && name !== '' && (controls as HTMLInputElement[]).some((other) =>
    other.type === 'radio' && other.checked && other.name === name && other.form === form);
  return !isPassed && (el.tabIndex >= 0 || el.shadowRoot?.delegatesFocus === true);
}

/** Focus the first control of `panel`, or the last: the first one that takes it (one that is hidden or disabled does not). */
export function wrapFocus(panel: HTMLElement, to: 'first' | 'last'): void {
  const controls = [...panel.querySelectorAll<HTMLElement>('*')].filter((el) => el.matches(CONTROLS) || el.shadowRoot?.delegatesFocus);
  for (const el of to === 'first' ? controls : [...controls].reverse()) {
    if (!isTabStop(el, controls)) continue;
    el.focus();
    if (panel.contains(activeIn(panel))) return; // `el`, or what it gave the focus to
  }
  panel.focus();
}

/** Whether nothing in the page has the focus. */
const isFree = ({ activeElement, body }: Document): boolean => !activeElement || activeElement === body;

/** What opened each sheet, by its root. */
const openers = new WeakMap<Node, HTMLElement | null>();

/** `opener`, or when that went with the sheet it was in, what opened that one, if it is still in the page. */
function stillThere(opener: HTMLElement | null): HTMLElement | null {
  let at: HTMLElement | null | undefined = opener;
  const seen = new Set<Node>(); // an opener may have been moved into the very sheet it opened
  while (at && !at.isConnected) {
    const sheet: Node | undefined = [...upFrom(at)].find((node) => openers.has(node));
    if (!sheet || seen.has(sheet)) return null;
    seen.add(sheet);
    at = openers.get(sheet);
  }
  return at ?? null;
}

const matches = (node: Node, selector: string): boolean => !!(node as Element).matches?.(selector);

/** Whether `node` is in something above the sheet `root`: not what holds the sheet, nor what holds its opener. */
function isAbove(root: Element, node: Node, layers = ABOVE): boolean {
  const from = stillThere(openers.get(root) ?? null);
  return [...upFrom(node)].some((at) => matches(at, layers) && !holds(at, root) && !(from && holds(at, from)));
}

/** What closes on Escape. */
const LAYERS = 'dialog, [popover], [role=dialog], [role=alertdialog], [role=menu], [role=listbox]';

/** Whether the browser knows a selector: `querySelector` throws for one that it does not. */
const isKnown = (selector: string): boolean => typeof CSS !== 'undefined' && !!CSS.supports?.(`selector(${selector})`);

/** Whether a native popover that Escape closes is open: it is over every sheet, wherever the focus is. */
function hasPopover(root: Element): boolean {
  if (!isKnown(':popover-open')) return false;
  // By the property: any value that the browser does not know is `manual` too.
  return [...root.ownerDocument.querySelectorAll<HTMLElement>(':popover-open')].some((el) => el.popover !== 'manual' && !holds(el, root));
}

/** Whether `el` can be seen and used: a drawer that is always in the page is hidden or inert while it is closed. */
const isShown = (el: Element): boolean =>
  !el.closest('[inert]') && (el.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) ?? true);

/** Whether a dialog, a menu or the like was put in the page after the sheet `root`, whatever has the focus. */
export function isUnderLayer(root: Element): boolean {
  return [...root.ownerDocument.querySelectorAll(`${LAYERS}, [role=tooltip]`)].some((el) =>
    root.compareDocumentPosition(el) === Node.DOCUMENT_POSITION_FOLLOWING && !el.closest(SHEET) &&
    isShown(el) && isAbove(root, el, `${LAYERS}, [role=tooltip]`));
}

/** Whether a key pressed at `node` is for a dialog or a menu over the sheet `root`, or in it: a native one closes on Escape by itself. */
export function isForLayerOver(root: Element, node: Node): boolean {
  if (hasPopover(root)) return true;
  const path = [...upFrom(node)];
  const at = path.indexOf(root);
  // In the sheet: a modal dialog only, the other does not close on Escape.
  if (at >= 0) return path.slice(0, at).some((inner) => matches(inner, isKnown(':modal') ? 'dialog:modal' : 'dialog'));
  if (path.some((outer) => matches(outer, SHEET))) return false; // which of two sheets is above is known by when they opened
  return isAbove(root, node, LAYERS);
}

/**
 * Move the focus into `panel`, unless a child took it already (`autoFocus`), and bring it back when Tab
 * takes it to the page behind, or to the guard on either side of the panel. The function returned gives it to
 * `opener`, if the panel is gone and nothing else took the focus.
 */
export function keepFocus(panel: HTMLElement, opener: HTMLElement | null): () => void {
  const root: Element = panel.closest(SHEET) ?? panel;
  const doc = panel.ownerDocument;
  // What opened it may have gone at once with a dialog of the host, which gave the focus back: to what has it now.
  const now = focusedElement();
  let back = stillThere(opener) ?? (now && !isFree(now.ownerDocument) && !holds(root, now) ? now : openers.get(root) ?? opener);
  openers.set(root, back);
  /** The end of the panel at which a Tab that is being pressed goes on. */
  let end: 'first' | 'last' | undefined;
  /** Whether it was opened from a menu or a dialog, whose way of closing may move the focus. */
  const isFromLayer = [...upFrom(opener)].some((at) => matches(at, ABOVE));
  /** Whether nothing was pressed since the sheet opened. */
  let isNew = true;
  const onKey = (e: KeyboardEvent) => {
    if (e.type === 'keydown') isNew = false; // the keyup may be that of the key that opened it
    end = e.type === 'keydown' && e.key === 'Tab' ? (e.shiftKey ? 'last' : 'first') : undefined;
  };
  const onOther = () => { end = undefined; isNew = false; }; // a press, or the keyboard goes to an iframe or another window, which get the keyup
  const onGuard = (e: Event) => {
    const near = e.target === panel.previousElementSibling ? 'first' : e.target === panel.nextElementSibling ? 'last' : undefined;
    if (!near) return;
    const from = (e as FocusEvent).relatedTarget as Node | null;
    // Without a key that was seen here (a Tab out of an iframe): on at the other end, or in at this one.
    wrapFocus(panel, end ?? ((near === 'first') === (!from || root.contains(from)) ? 'last' : 'first'));
  };
  const onFocus = (e: FocusEvent) => {
    const from = e.relatedTarget as Element | null;
    const isLeaving = !from || root.contains(from) || isHostOf(from, root);
    const target = e.composedPath()[0] as HTMLElement;
    if (!isLeaving || root.contains(activeIn(panel)) || isAbove(root, target)) return;
    if (doc.activeElement && isAbove(root, doc.activeElement)) return; // a sheet above has brought it back to itself
    if (isNew && isFromLayer && !back?.isConnected) {
      // The menu or dialog that it was opened from has gone, and gives the focus back a moment later (Radix does).
      isNew = false;
      openers.set(root, back = target); // that is where it goes when the sheet closes
      (from && root.contains(from) ? from as HTMLElement : panel).focus({ preventScroll: true });
      return;
    }
    if (!end) return;
    const to = end;
    end = undefined; // once for a press: a focus trap around the opener may take it back, and is not fought over
    wrapFocus(panel, to);
  };
  const stop = new AbortController();
  const { signal } = stop;
  for (const type of ['keydown', 'keyup'] as const) doc.addEventListener(type, onKey, { capture: true, signal });
  doc.addEventListener('pointerdown', onOther, { capture: true, signal });
  doc.defaultView?.addEventListener('blur', onOther, { signal });
  root.addEventListener('focusin', onGuard, { signal });
  doc.addEventListener('focusin', onFocus, { signal });
  const active = activeIn(panel);
  if (!root.contains(active) && !(active && isAbove(root, active))) panel.focus({ preventScroll: true });
  return () => {
    stop.abort();
    if (panel.isConnected) return; // still open: only the effect runs again
    const isLost = isFree(doc) && (isFree(document) || document.activeElement === doc.defaultView?.frameElement);
    if (isLost) stillThere(back)?.focus({ preventScroll: true });
  };
}
