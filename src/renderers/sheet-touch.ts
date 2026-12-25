/**
 * What a finger does on an open `Sheet` (i2mint/zodal-ui-shadcn#75): the page behind stays where it
 * is, and a downward swipe from the panel's top moves the panel along and closes it.
 *
 * Plain listeners, not React's: a `touchmove` that may be refused must not be passive, and React's is.
 */

/** How far (CSS px) a downward drag on a bottom sheet must travel to close it. */
export const SWIPE_CLOSE_PX = 60;
/** How far (CSS px) a finger moves before its direction counts. */
const SLOP_PX = 6;

/** The element whose `overflow` the viewport takes (CSS Overflow 3, "Overflow Viewport Propagation"). */
function viewportElement(doc: Document): HTMLElement {
  const { documentElement: root, body } = doc;
  const isVisible = (el: HTMLElement) => /^(visible)?$/.test(getComputedStyle(el).overflowY);
  return isVisible(root) && body && !isVisible(body) ? body : root;
}

/** The pages held now, by how many sheets hold each: two may be open at once. */
const held = new WeakMap<Document, { count: number; release: () => void }>();

/** Keep a finger or a wheel from scrolling the page until the function returned is called. What the host scrolls meanwhile stays. */
export function holdPage(doc: Document): () => void {
  const before = held.get(doc);
  if (before) before.count++;
  else held.set(doc, { count: 1, release: hold(doc) });
  let isHeld = true;
  return () => {
    const now = held.get(doc);
    if (!isHeld || !now) return;
    isHeld = false;
    if (--now.count > 0) return;
    held.delete(doc);
    now.release();
  };
}

function hold(doc: Document): () => void {
  const view = doc.defaultView;
  const el = viewportElement(doc);
  // Where the scrollbar takes room, the page would move sideways as it goes.
  const bar = view ? view.innerWidth - doc.documentElement.clientWidth : 0;
  const padding = bar > 0 ? (parseFloat(getComputedStyle(el).paddingRight) || 0) + bar : 0;
  // The sides too: `overflow` reads empty when only one of them is set, and they do when it was set with a `var()`.
  const releases = [
    ...(bar > 0 ? [override(el, ['padding-right'], `${padding}px`, ['padding', 'padding-right'])] : []),
    override(el, ['overflow', 'overflow-x', 'overflow-y'], 'hidden', ['overflow', 'overflow-x', 'overflow-y']),
  ];
  return () => { for (const release of releases) release(); };
}

/**
 * Set an inline style; the function returned puts back what `el` had among the properties `own`. Not when the host has
 * set it meanwhile: a dialog of the host that was closing as the sheet opened has then taken its own lock off, and what
 * was found is that lock. `parts` are the properties that the first of them sets, itself included: when the host has set
 * some, the others are put back.
 */
function override(el: HTMLElement, parts: [name: string, ...sides: string[]], value: string, own: string[]): () => void {
  const read = (prop: string) => [prop, el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)] as const;
  const before = own.map(read).filter(([, was]) => was !== '');
  el.style.setProperty(parts[0], value);
  const set = parts.map(read);
  return () => {
    const ours = set.filter(([prop, was, priority]) => el.style.getPropertyValue(prop) === was && el.style.getPropertyPriority(prop) === priority);
    for (const [prop] of ours) el.style.removeProperty(prop);
    const isAll = ours.length === set.length;
    for (const [prop, was, priority] of before) if (isAll || ours.some(([one]) => one === prop)) el.style.setProperty(prop, was, priority);
  };
}

/** Whether a finger that moves by `dx`, `dy` scrolls `el`. */
function scrolls(el: Element, dx: number, dy: number): boolean {
  const isDown = Math.abs(dy) >= Math.abs(dx);
  const { overflowX, overflowY } = getComputedStyle(el);
  if (!/auto|scroll/.test(isDown ? overflowY : overflowX)) return false;
  const [delta, at, most] = isDown ? [dy, el.scrollTop, el.scrollHeight - el.clientHeight] : [dx, Math.abs(el.scrollLeft), el.scrollWidth - el.clientWidth];
  if (most < 1) return false;
  // Sideways the start may be at either end (right to left): any room will do.
  return isDown ? (delta > 0 ? at > 0 : at < most - 1) : true;
}

/** Whether a finger on `el` moves something of its own: a slider, the text of a field sideways, or what leaves the browser no pan that way (`touch-action`). */
function takesTouch(el: Element, isDown: boolean): boolean {
  if (el.matches('input[type="range"]')) return true; // either way: to refuse its first move could stop the slider
  if (!isDown && el.matches('input, textarea') && el.scrollWidth > el.clientWidth) return true;
  const action = getComputedStyle(el).touchAction;
  return !!action && !(isDown ? /auto|manipulation|pan-(y|up|down)/ : /auto|manipulation|pan-(x|left|right)/).test(action);
}

/** On a page that is zoomed in, a finger moves the part that is seen, sheet and all: it is left alone. */
const isZoomed = (): boolean => (window.visualViewport?.scale ?? 1) > 1.01;

export interface SheetTouch {
  /** The scrim and the panel together: a finger on either leaves the page alone. */
  root: HTMLElement;
  panel: HTMLElement;
  /** The part of the panel that can always be pulled down (the grabber and the title); none: no swipe closes it. */
  head?: HTMLElement | null;
  /** The part of `head` that the browser never pans from: it pulls the panel on a zoomed page too. */
  grabber?: HTMLElement | null;
  onClose: () => void;
}

/** Listen on an open sheet; returns the function that stops it. */
export function listenToTouch({ root, panel, head, grabber, onClose }: SheetTouch): () => void {
  let start: { x: number; y: number; path: Element[] } | undefined;
  /** What the finger does, once it has moved far enough to tell. */
  let kind: 'pull' | 'scroll' | 'hold' | undefined;
  const isStill = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const move = (y: number, isBack = false) => {
    panel.style.transition = isBack && !isStill ? 'transform 150ms ease-out' : 'none';
    panel.style.transform = y > 0 ? `translateY(${y}px)` : '';
  };
  const onStart = (e: TouchEvent) => {
    if (start && kind === 'pull') move(0, true);
    kind = undefined;
    const [touch] = e.touches;
    const path = e.composedPath();
    const isLeft = e.defaultPrevented || (isZoomed() && !(grabber && path.includes(grabber))); // to what refused it, or to the browser
    if (!touch || e.touches.length > 1 || isLeft) return void (start = undefined);
    const until = path.indexOf(root);
    start = { x: touch.clientX, y: touch.clientY, path: path.slice(0, until < 0 ? 0 : until).filter((x): x is Element => (x as Node).nodeType === 1) }; // not `instanceof`, which fails in an iframe
  };
  const kindOf = (dx: number, dy: number): typeof kind => {
    const { path } = start!;
    const isHead = !!head && path.includes(head);
    // What takes the finger itself comes first; the grabber is one only so that the browser leaves it to us.
    if (!isHead && path.some((el) => takesTouch(el, Math.abs(dy) >= Math.abs(dx)))) return 'scroll';
    if (path.some((el) => el !== panel && scrolls(el, dx, dy))) return 'scroll';
    return head && dy > Math.abs(dx) && path.includes(panel) ? 'pull' : 'hold';
  };
  const onMove = (e: TouchEvent) => {
    const [touch] = e.touches;
    if (!start || !touch || e.touches.length > 1) return; // two fingers zoom
    if (e.defaultPrevented) { // something in the sheet has taken the finger
      if (kind === 'pull') move(0, true);
      kind = 'scroll';
    }
    const [dx, dy] = [touch.clientX - start.x, touch.clientY - start.y];
    if (!kind && Math.hypot(dx, dy) >= SLOP_PX) kind = kindOf(dx, dy);
    // Before the direction is known too: a browser that is let go on takes the rest of the gesture for the page.
    if ((kind ?? kindOf(dx, dy)) !== 'scroll' && e.cancelable) e.preventDefault();
    if (kind === 'pull') move(dy);
  };
  const onEnd = (e: TouchEvent) => {
    const [touch] = e.changedTouches;
    const dy = start && touch ? touch.clientY - start.y : 0;
    const isPull = kind === 'pull' || (!kind && !!head && !!start?.path.includes(head));
    start = kind = undefined;
    if (!isPull) return;
    if (e.type === 'touchend' && dy >= SWIPE_CLOSE_PX) onClose();
    // Also after `onClose`: a host may keep it open.
    move(0, true);
  };
  root.addEventListener('touchstart', onStart, { passive: true });
  root.addEventListener('touchmove', onMove, { passive: false });
  root.addEventListener('touchend', onEnd);
  root.addEventListener('touchcancel', onEnd);
  return () => {
    root.removeEventListener('touchstart', onStart);
    root.removeEventListener('touchmove', onMove);
    root.removeEventListener('touchend', onEnd);
    root.removeEventListener('touchcancel', onEnd);
    Object.assign(panel.style, { transform: '', transition: '' }); // turned to a side panel while pulled
  };
}
