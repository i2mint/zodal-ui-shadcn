/**
 * Where the keyboard goes while a `Sheet` is open (i2mint/zodal-ui-shadcn#79): the focus goes into it,
 * Tab stays inside, and the focus goes back to what opened it.
 *
 * The browser decides where Tab goes; what is caught is only the way out, at a guard before and after the
 * panel or on the page behind ({@link keepFocus}). So which control comes next has to be known only at the two
 * ends ({@link wrapFocus}). What the host focuses itself is meant, and so is Tab from there; a dialog or a menu
 * above the sheet keeps its own focus.
 */
import { activeIn, holds, isHostOf, upFrom } from './dom-trees.js';

/** What may be above the sheet: it has the focus for itself. */
const ABOVE = 'dialog, [popover], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=status], [role=alert], [aria-live], [data-zodal-sheet-root]';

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

/**
 * Move the focus into `panel`, unless a child took it already (`autoFocus`), and bring it back when Tab
 * takes it to the page behind. The function returned gives it to `opener`, if the panel is gone and
 * nothing else took the focus.
 */
export function keepFocus(panel: HTMLElement, opener: HTMLElement | null): () => void {
  const root = panel.closest('[data-zodal-sheet-root]') ?? panel;
  const doc = panel.ownerDocument;
  // An opener that went as the sheet opened (a button of another sheet): the focus is where that one gave it back.
  const back = opener?.isConnected ? opener : focusedElement();
  const isAbove = (node: Node) => [...upFrom(node)].some((at) =>
    !!(at as Element).matches?.(ABOVE) && !holds(at, root) && !(back && holds(at, back)));
  /** The end of the panel at which a Tab that is being pressed goes on. */
  let end: 'first' | 'last' | undefined;
  const onKey = (e: KeyboardEvent) => { end = e.type === 'keydown' && e.key === 'Tab' ? (e.shiftKey ? 'last' : 'first') : undefined; };
  const onFocus = (e: FocusEvent) => {
    const from = e.relatedTarget as Element | null;
    const isLeaving = !from || root.contains(from) || isHostOf(from, root);
    if (!end || !isLeaving || root.contains(activeIn(panel)) || isAbove(e.composedPath()[0] as Node)) return;
    const to = end;
    end = undefined; // once for a press: a focus trap around the opener may take it back, and is not fought over
    wrapFocus(panel, to);
  };
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('keyup', onKey, true);
  doc.addEventListener('focusin', onFocus);
  const active = activeIn(panel);
  if (!root.contains(active) && !(active && isAbove(active))) panel.focus({ preventScroll: true });
  return () => {
    doc.removeEventListener('keydown', onKey, true);
    doc.removeEventListener('keyup', onKey, true);
    doc.removeEventListener('focusin', onFocus);
    if (panel.isConnected) return; // still open: only the effect runs again
    const isLost = isFree(doc) && (isFree(document) || document.activeElement === doc.defaultView?.frameElement);
    if (isLost && back?.isConnected) back.focus({ preventScroll: true });
  };
}
