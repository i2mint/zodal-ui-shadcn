/**
 * Escape on an open `Sheet` (i2mint/zodal-ui-shadcn#82): it closes one thing at a time, the one on top. That is the
 * sheet opened last, unless something in it or over it took the key (a suggestion list, a question, a menu, a dialog).
 */
import { isForLayerOver } from './sheet-focus.js';

/** The open sheets, by their roots, the one opened last at the end. */
const openSheets: Element[] = [];

/** The sheet that each sheet is rendered in, if any, by their roots. */
const parents = new WeakMap<Element, Element | null>();

function isWithin(sheet: Element, outer: Element): boolean {
  let at = parents.get(sheet);
  while (at && at !== outer) at = parents.get(at);
  return !!at;
}

/** Call `close` for each Escape that is for the sheet `root`, rendered in the sheet `parent`, until the function returned is called. */
export function closeOnEscape(root: Element, parent: Element | null, close: () => void): () => void {
  parents.set(root, parent);
  // Of two that open at once, React runs the effects of the inner one first: it is on top all the same.
  const inner = openSheets.findIndex((sheet) => isWithin(sheet, root));
  openSheets.splice(inner < 0 ? openSheets.length : inner, 0, root);
  const onKey = (e: KeyboardEvent) => {
    // Taken already, or for the input method, whose list of candidates it closes.
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
    if (openSheets.at(-1) !== root || isForLayerOver(root, e.composedPath()[0] as Node)) return;
    e.preventDefault(); // the sheet below hears it next, when this one may be gone
    close();
  };
  // Its own document too: a sheet in an iframe has the focus there.
  const documents = new Set([document, root.ownerDocument]);
  for (const doc of documents) doc.addEventListener('keydown', onKey);
  return () => {
    openSheets.splice(openSheets.indexOf(root), 1);
    for (const doc of documents) doc.removeEventListener('keydown', onKey);
  };
}
