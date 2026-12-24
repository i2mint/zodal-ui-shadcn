/** The page as it is drawn: who holds a node, and who has the focus, across slots and shadow trees (`closest`, `contains` and `document.activeElement` stop at them). */

/** The node that holds another as the page is drawn: the slot it is put in, its parent, or a shadow root's host. */
const holderOf = (node: Node): Node | null | undefined =>
  (node as Element).assignedSlot ?? node.parentNode ?? (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? (node as ShadowRoot).host : null); // an `<a>` has a `host` too: a string

/** A node and all that holds it. (`closest` and `contains` stop at a shadow root and do not see a slot.) */
export function* upFrom(node: Node | null | undefined): Generator<Node> {
  for (let at = node; at; at = holderOf(at)) yield at;
}

export const holds = (around: Node, node: Node): boolean => [...upFrom(node)].includes(around);

/** Whether `el` is the host of a shadow tree that `node` is in, at any depth (a closed one too). */
export const isHostOf = (el: Element, node: Node): boolean =>
  [...upFrom(node)].some((at) => at.nodeType === Node.DOCUMENT_FRAGMENT_NODE && (at as ShadowRoot).host === el);

/**
 * The focused element as `node`'s own tree sees it: in a shadow tree, `document.activeElement` is
 * only the host, and what a web component focuses inside itself is that component to the tree around it.
 */
export const activeIn = (node: Node | null): Element | null =>
  node ? ((node.getRootNode() as Document | ShadowRoot).activeElement ?? null) : null;
