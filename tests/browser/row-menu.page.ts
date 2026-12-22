/**
 * The page of row-menu.browser.mjs: a RowMenu inside Radix's own focus trap, one in a native modal
 * dialog, and a bar's "more" menu in each kind of overlay that could cover or displace it.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { FocusScope } from '@radix-ui/react-focus-scope';
import { NameInput, OperationBar, RowMenu } from '../../src/index.js';

const h = React.createElement;
const operations = [{ name: 'use', label: 'Use' }, { name: 'rename', label: 'Rename' }, { name: 'trash', label: 'Trash', variant: 'destructive' }];
const ran: string[] = [];
(window as any).ran = ran;
const menu = (label: string) => h(RowMenu, { label, operations, onRun: (op) => { ran.push(`${label}:${op.name}`); } });

/** A bar whose operations are all in its "more" menu. */
const bar = (label: string, menuProps = {}) => h(OperationBar, { operations: operations.map((o) => ({ ...o, placement: 'menu' as const })), menuProps: { label, ...menuProps }, onRun: (op) => { ran.push(`${label}:${op.name}`); } });
const detached = document.createElement('div');
const centred = { position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 200, height: 120 } as const;

/** An overlay whose trap takes every press outside it before anyone else sees it. */
function CapturingTrap() {
  const box = React.useRef<HTMLDivElement>(null);
  const [inside, setInside] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    const block = (e: Event) => { if (!box.current?.contains(e.target as Node)) { e.preventDefault(); e.stopImmediatePropagation(); } };
    const back = (e: FocusEvent) => { if (!box.current?.contains(e.target as Node)) { e.stopImmediatePropagation(); box.current?.querySelector('button')?.focus(); } };
    for (const type of ['pointerdown', 'mousedown', 'click']) document.addEventListener(type, block, true);
    document.addEventListener('focusin', back, true);
    return () => {
      for (const type of ['pointerdown', 'mousedown', 'click']) document.removeEventListener(type, block, true);
      document.removeEventListener('focusin', back, true);
    };
  }, []);
  return h('div', { ref: box }, bar('capturing', { container: inside ?? undefined }), h('div', { ref: setInside }));
}

/** A bar in a popover in a modal dialog, or in a modal dialog in a popover: the outer one is the one closed. */
function Nested({ kind }: { kind: string }) {
  const outer = React.useRef<any>(null);
  const inner = React.useRef<any>(null);
  const popoverOutside = kind === 'dialog in popover';
  React.useEffect(() => {
    if (popoverOutside) { outer.current.showPopover(); inner.current.showModal(); }
    else { outer.current.showModal(); inner.current.showPopover(); }
  }, [popoverOutside]);
  return h(popoverOutside ? 'div' : 'dialog', { ref: outer, id: 'outer', popover: popoverOutside ? 'manual' : undefined },
    h(popoverOutside ? 'dialog' : 'div', { ref: inner, popover: popoverOutside ? undefined : 'manual' }, bar(kind)));
}

/** One overlay with a bar in it, by the name of its menu button. */
function Overlay({ kind }: { kind: string }) {
  const ref = React.useRef<any>(null);
  React.useEffect(() => {
    if (kind === 'popover') { ref.current.setAttribute('popover', 'auto'); ref.current.showPopover(); }
    if (kind === 'shown') ref.current.show();
    if (kind === 'modal') ref.current.showModal();
  }, [kind]);
  if (kind === 'capturing') return h(CapturingTrap);
  if (kind.includes(' in ')) return h(Nested, { kind });
  if (kind.endsWith('naming')) {
    const naming = h(RowMenu, { label: kind, children: (close) => h(NameInput, { label: 'New name', onDone: close }) });
    return kind === 'naming' ? naming : h(FocusScope, { trapped: true, loop: true } as any, naming);
  }
  if (kind === 'detached') return bar(kind, { container: detached });
  if (kind === 'overlay') return h('div', { style: { position: 'fixed', inset: 0, zIndex: 9999, background: 'white' } }, bar(kind));
  if (kind === 'popover') return h('div', { ref, style: { width: 300, height: 200 } }, bar(kind));
  return h('dialog', { ref, style: { ...centred, margin: 0 } }, bar(kind)); // moved with a transform: shown or modal
}

function Page() {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [trapped, setTrapped] = React.useState(true);
  return h('div', null,
    h('button', { id: 'outside', onClick: () => { setTrapped(false); dialog.current!.showModal(); } }, 'outside'),
    trapped ? h(FocusScope, { trapped: true, loop: true, id: 'scope' } as any, h('input', { id: 'field' }), menu('trap')) : null,
    h('dialog', { ref: dialog }, h('p', null, 'A native modal dialog'), menu('native')));
}
if (document.getElementById('root')) {
  const root = createRoot(document.getElementById('root')!);
  root.render(h(Page));
  (window as any).show = (kind: string) => root.render(h(Overlay, { kind, key: kind }));
} else {
  // The whole document as the React root (as a framework that hydrates it has), with the trap in place, not in a portal.
  createRoot(document).render(h('html', null, h('head', null, h('style', null, '.fixed{position:fixed}.inset-0{inset:0}')), h('body', null, h(FocusScope, { trapped: true, loop: true } as any, h('input', { id: 'field' }), menu('document')))));
}
