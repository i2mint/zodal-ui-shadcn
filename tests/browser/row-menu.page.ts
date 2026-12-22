/** The page of row-menu.browser.mjs: a RowMenu inside Radix's own focus trap, and one in a native modal dialog. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { FocusScope } from '@radix-ui/react-focus-scope';
import { RowMenu } from '../../src/index.js';

const h = React.createElement;
const operations = [{ name: 'use', label: 'Use' }, { name: 'rename', label: 'Rename' }, { name: 'trash', label: 'Trash', variant: 'destructive' }];
const ran: string[] = [];
(window as any).ran = ran;
const menu = (label: string) => h(RowMenu, { label, operations, onRun: (op) => { ran.push(`${label}:${op.name}`); } });

function Page() {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const [trapped, setTrapped] = React.useState(true);
  return h('div', null,
    h('button', { id: 'outside', onClick: () => { setTrapped(false); dialog.current!.showModal(); } }, 'outside'),
    trapped ? h(FocusScope, { trapped: true, loop: true, id: 'scope' } as any, h('input', { id: 'field' }), menu('trap')) : null,
    h('dialog', { ref: dialog }, h('p', null, 'A native modal dialog'), menu('native')));
}
createRoot(document.getElementById('root')!).render(h(Page));
