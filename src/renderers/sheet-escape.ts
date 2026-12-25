/**
 * Escape on an open `Sheet` (i2mint/zodal-ui-shadcn#82): it closes one thing at a time, the one on top. That is the
 * sheet opened last, unless something in it or over it took the key (a suggestion list, a question, a menu, a dialog).
 *
 * A dialog of the host under the sheet listens on the whole page and hears the key first (Radix does). It may refuse
 * it (`preventDefault`) to stay open: that says nothing about the sheet, which closes.
 */
import { isForLayerOver, isUnderLayer } from './sheet-focus.js';

/** An open sheet: the ref of its root, which is another element when its `container` changes. */
type SheetRef = { readonly current: Element | null };

/** The open sheets, the one on top at the end. */
const openSheets: SheetRef[] = [];

/** Not one that a `Suspense` around it hides: it has no element. */
const topSheet = () => openSheets.filter((open) => open.current).at(-1);

/** The sheet that each sheet is rendered in, if any. */
const parents = new WeakMap<SheetRef, SheetRef | null>();

function isWithin(sheet: SheetRef, outer: SheetRef): boolean {
  let at = parents.get(sheet);
  while (at && at !== outer) at = parents.get(at);
  return !!at;
}

/** Put `sheet`, rendered in the sheet `parent`, on top of the open ones until the function returned is called. */
export function putOnTop(sheet: SheetRef, parent: SheetRef | null): () => void {
  parents.set(sheet, parent);
  // Of two that open at once, React runs the effects of the inner one first: it is on top all the same.
  const inner = openSheets.findIndex((open) => isWithin(open, sheet));
  openSheets.splice(inner < 0 ? openSheets.length : inner, 0, sheet);
  return () => { openSheets.splice(openSheets.indexOf(sheet), 1); };
}

/** The keys refused before they got to the element that has the focus, and whether something took them after that. */
const refused = new WeakMap<Event, { isTaken: boolean }>();

/** The keys that came while a layer of the host was over the sheet on top: it may be gone when the sheet hears the key. */
const layered = new WeakSet<Event>();

/** Heard after every listener that captures on the document or the window, and before the element that has the focus. */
function watch(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || !e.defaultPrevented || refused.has(e)) return;
  const key = { isTaken: false };
  refused.set(e, key);
  const prevent = e.preventDefault;
  e.preventDefault = () => { key.isTaken = true; prevent.call(e); };
}

function isTaken(e: KeyboardEvent): boolean {
  const early = refused.get(e);
  return early ? early.isTaken || layered.has(e) : e.defaultPrevented;
}

/** The keys that nothing had taken as they left the page's elements: what refuses one after that is a shortcut of the whole page. */
const free = new WeakSet<Event>();

/** Call `close` for each Escape that is for `sheet`, until the function returned is called. */
export function closeOnEscape(sheet: SheetRef, close: () => void): () => void {
  /** Heard before any other listener. */
  const onFirst = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && sheet.current && topSheet() === sheet && isUnderLayer(sheet.current)) layered.add(e);
  };
  const onKey = (e: KeyboardEvent) => {
    const root = sheet.current;
    // Held down, or for the input method, whose list of candidates it closes (229: Safari, as that ends).
    if (e.key !== 'Escape' || e.repeat || e.isComposing || e.keyCode === 229) return;
    if (!root || topSheet() !== sheet || (isTaken(e) && !free.has(e)) || isForLayerOver(root, e.composedPath()[0] as Node)) return;
    free.delete(e);
    e.preventDefault(); // the sheet below hears it next, when this one may be gone
    close();
  };
  const stop = new AbortController();
  // Its own document too: a sheet in an iframe has the focus there.
  for (const doc of new Set([document, sheet.current?.ownerDocument ?? document])) {
    doc.defaultView?.addEventListener('keydown', onFirst, { capture: true, signal: stop.signal });
    // A function of its own for each sheet: one that is shared is added once, and goes with the first that closes.
    doc.documentElement.addEventListener('keydown', (e) => watch(e), { capture: true, signal: stop.signal });
    doc.documentElement.addEventListener('keydown', (e) => { if (!isTaken(e)) free.add(e); }, { signal: stop.signal });
    doc.addEventListener('keydown', onKey, { signal: stop.signal });
  }
  return () => stop.abort();
}
