/** Audio and video content cells play in place (zodal#114). */
import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { contentCellRenderers, usePress } from '../src/index.js';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const draw = (ref: object) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const Cell = contentCellRenderers[0]!.renderer;
  act(() => root.render(React.createElement(Cell, { value: ref, config: {} as any, row: {} })));
  return host.firstElementChild!;
};
const ref = (mimeType: string, url: string | undefined = '/f') => ({ _tag: 'ContentRef', field: 'take', itemId: '1', mimeType, url });
afterEach(() => document.body.replaceChildren());

describe('media content cells', () => {
  for (const [mime, tag] of [['audio/mpeg', 'AUDIO'], ['video/mp4', 'VIDEO']] as const) {
    it(`${mime} is a lazy ${tag.toLowerCase()} player, not a download`, () => {
      const player = draw(ref(mime));
      expect(player.tagName).toBe(tag);
      expect(player.getAttribute('src')).toBe('/f');
      expect(player.getAttribute('preload')).toBe('none');
      expect(player.hasAttribute('controls')).toBe(true);
    });
  }

  it('keeps the download link for other types, and a placeholder without a url', () => {
    expect(draw(ref('application/pdf')).tagName).toBe('A');
    expect(draw({ ...ref('audio/mpeg'), url: undefined }).tagName).toBe('SPAN');
  });

  it('starting one player pauses the one already playing', () => {
    const first = draw(ref('audio/mpeg')) as HTMLMediaElement;
    const second = draw(ref('video/mp4')) as HTMLMediaElement;
    Object.defineProperty(first, 'paused', { value: false });
    first.pause = vi.fn();
    second.pause = vi.fn();
    act(() => second.dispatchEvent(new Event('play', { bubbles: true })));
    expect(first.pause).toHaveBeenCalled();
    expect(second.pause).not.toHaveBeenCalled();
  });

  it('a press on the player is not a press on the row around it', () => {
    const open = vi.fn();
    const host = document.body.appendChild(document.createElement('div'));
    const Cell = contentCellRenderers[0]!.renderer;
    function Row() {
      const { props } = usePress(open);
      return React.createElement('div', props, React.createElement(Cell, { value: ref('audio/mpeg'), config: {} as any, row: {} }));
    }
    act(() => createRoot(host).render(React.createElement(Row)));
    const row = host.firstElementChild!;
    const player = row.querySelector('audio')!;
    act(() => void player.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })));
    expect(row.hasAttribute('data-pressed')).toBe(false);
    act(() => player.click());
    expect(open).not.toHaveBeenCalled();
  });
});
