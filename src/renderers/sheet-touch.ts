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

/** Keep the page from scrolling until the function returned is called; then it is where it was. */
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
  const { overflow, paddingRight } = el.style;
  const [left, top] = [view?.scrollX ?? 0, view?.scrollY ?? 0];
  // Where the scrollbar takes room, the page would move sideways as it goes.
  const bar = view ? view.innerWidth - doc.documentElement.clientWidth : 0;
  if (bar > 0) el.style.paddingRight = `${(parseFloat(getComputedStyle(el).paddingRight) || 0) + bar}px`;
  el.style.overflow = 'hidden';
  return () => {
    Object.assign(el.style, { overflow, paddingRight });
    if (view && (view.scrollX !== left || view.scrollY !== top)) view.scrollTo({ left, top, behavior: 'instant' });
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

/** Whether a finger on `el` moves something of its own: a slider, or what says so (`touch-action: none`). */
const takesTouch = (el: Element): boolean => el.matches('input[type="range"]') || getComputedStyle(el).touchAction === 'none';

export interface SheetTouch {
  /** The scrim and the panel together: a finger on either leaves the page alone. */
  root: HTMLElement;
  panel: HTMLElement;
  /** The part of the panel that can always be pulled down (the grabber and the title); none: no swipe closes it. */
  head?: HTMLElement | null;
  onClose: () => void;
}

/** Listen on an open sheet; returns the function that stops it. */
export function listenToTouch({ root, panel, head, onClose }: SheetTouch): () => void {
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
    if (!touch || e.touches.length > 1) return void (start = undefined);
    const path = e.composedPath();
    const until = path.indexOf(root);
    start = { x: touch.clientX, y: touch.clientY, path: path.slice(0, until < 0 ? 0 : until).filter((x): x is Element => x instanceof Element) };
  };
  const kindOf = (dx: number, dy: number): typeof kind => {
    const { path } = start!;
    const isHead = !!head && path.includes(head);
    // What takes the finger itself comes first; the grabber is one only so that the browser leaves it to us.
    if (!isHead && path.some(takesTouch)) return 'scroll';
    if (path.some((el) => el !== panel && scrolls(el, dx, dy))) return 'scroll';
    return head && dy > Math.abs(dx) && path.includes(panel) ? 'pull' : 'hold';
  };
  const onMove = (e: TouchEvent) => {
    const [touch] = e.touches;
    if (!start || !touch || e.touches.length > 1) return; // two fingers zoom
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
  };
}
