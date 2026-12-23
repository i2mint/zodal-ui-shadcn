/**
 * Where the keyboard goes while a `Sheet` is open (i2mint/zodal-ui-shadcn#79): the focus goes into it,
 * Tab stays inside, and the focus goes back to what opened it.
 *
 * The browser decides where Tab goes; what is caught is only the way out, at a guard before and after the
 * panel ({@link wrapFocus}) or on the page behind ({@link keepFocus}). So nothing here has to know which
 * control comes next (a radio group, a web component), and a dialog or a menu above the sheet keeps its own.
 */

/** What may be above the sheet: it has the focus for itself. */
const ABOVE = 'dialog, [popover], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [role=status], [role=alert], [aria-live], [data-zodal-sheet-root]';

const CONTROLS = 'a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable], [tabindex]';

/** The focused element, also inside web components. */
export function focusedElement(): HTMLElement | null {
  let el = typeof document === 'undefined' ? null : document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el as HTMLElement | null;
}

/** The focused element as the tree of `node` sees it. */
const activeIn = (node: Node): HTMLElement | null => (node.getRootNode() as Document | ShadowRoot).activeElement as HTMLElement | null;

/** Focus the first control of `panel`, or the last: the first one that takes it (one that is hidden or disabled does not). */
export function wrapFocus(panel: HTMLElement, to: 'first' | 'last'): void {
  const controls = [...panel.querySelectorAll<HTMLElement>(CONTROLS)].filter((el) => el.tabIndex >= 0);
  for (const el of to === 'first' ? controls : controls.reverse()) {
    el.focus();
    if (activeIn(panel) === el) return;
  }
  panel.focus();
}

/**
 * Move the focus into `panel`, unless a child took it already (`autoFocus`), and bring it back when Tab
 * takes it to the page behind. The function returned gives it to `opener`, if the panel is gone and
 * nothing else took the focus.
 */
export function keepFocus(panel: HTMLElement, opener: HTMLElement | null): () => void {
  const root = panel.closest('[data-zodal-sheet-root]') ?? panel;
  const doc = panel.ownerDocument;
  const isInside = () => root.contains(activeIn(panel));
  let last: HTMLElement = panel;
  // Only Tab: what the host focuses, or a press on something above the scrim, is meant.
  let isTab = false;
  // A focus trap around the opener may take it back at once: then it is left there, not fought over.
  let isMoving = false;
  const moveTo = (el: HTMLElement) => {
    isMoving = true;
    el.focus({ preventScroll: true });
    isMoving = false;
  };
  const onKey = (e: KeyboardEvent) => { isTab = e.key === 'Tab'; };
  const onPress = () => { isTab = false; };
  const isAbove = (e: Event) => e.composedPath().some((node) => {
    const el = node as Element;
    return !!el.matches?.(ABOVE) && !el.contains(root) && !(opener && el.contains(opener));
  });
  // Heard on the panel: in a shadow tree, a move from one of its controls to another does not leave that tree.
  const onInside = () => { last = activeIn(panel) ?? panel; };
  const onFocus = (e: FocusEvent) => {
    if (isTab && !isMoving && !isInside() && !isAbove(e)) moveTo(last.isConnected ? last : panel);
  };
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('pointerdown', onPress, true);
  doc.addEventListener('focusin', onFocus);
  panel.addEventListener('focusin', onInside);
  if (isInside()) last = activeIn(panel)!;
  else moveTo(panel);
  return () => {
    doc.removeEventListener('keydown', onKey, true);
    doc.removeEventListener('pointerdown', onPress, true);
    doc.removeEventListener('focusin', onFocus);
    panel.removeEventListener('focusin', onInside);
    if (panel.isConnected) return; // still open: only the effect runs again
    const active = document.activeElement;
    if ((!active || active === document.body) && opener?.isConnected) opener.focus({ preventScroll: true });
  };
}
