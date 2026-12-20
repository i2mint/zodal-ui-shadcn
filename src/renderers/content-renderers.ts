/**
 * Content-aware renderers for bifurcated collections (React/shadcn).
 *
 * Cell: image thumbnail, inline audio / video player, else a download link. For a richer
 * player, register a renderer above `PRIORITY.LIBRARY` for those fields.
 * Form: file upload input with accept/maxSize
 */

import React from 'react';
import { isContentRef } from '@zodal/core';
import { PRIORITY } from '@zodal/ui';
import type { RendererEntry } from '@zodal/ui';
import type { CellProps, FormFieldProps } from '../types.js';
import { errorAria, errorMessage, fieldId } from '../field-error.js';

/** `'audio'` or `'video'` for a playable MIME type, else `undefined`. */
function mediaKind(mimeType: string | undefined): 'audio' | 'video' | undefined {
  const type = mimeType?.split('/')[0];
  return type === 'audio' || type === 'video' ? type : undefined;
}

/** One inline player at a time: starting one pauses the others in the same document. */
function pauseOtherPlayers(event: { currentTarget: Element }): void {
  const playing = event.currentTarget;
  playing.ownerDocument.querySelectorAll<HTMLMediaElement>('[data-zodal-media]').forEach((other) => {
    if (other !== playing && !other.paused) other.pause();
  });
}

// ============================================================================
// Cell Renderer: Content download/preview
// ============================================================================

function ContentCell({ value, config }: CellProps) {
  if (isContentRef(value)) {
    const ref = value;

    // Image preview
    if (ref.mimeType?.startsWith('image/') && ref.url) {
      return React.createElement('a', {
        href: ref.url,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'inline-block',
      },
        React.createElement('img', {
          src: ref.url,
          alt: ref.field,
          className: 'h-8 w-16 object-cover rounded',
        }),
      );
    }

    // Inline player for audio and video
    const kind = mediaKind(ref.mimeType);
    if (kind && ref.url) {
      return React.createElement(kind, {
        src: ref.url,
        controls: true,
        // Nothing is fetched until play: a table of fifty recordings costs no bandwidth.
        preload: 'none',
        'aria-label': config.header || ref.field,
        'data-zodal-media': '',
        className: kind === 'audio' ? 'h-8 w-56 max-w-full' : 'max-h-24 w-40 max-w-full rounded',
        onPlay: pauseOtherPlayers,
        // A row with its own click handler must not open when someone presses play.
        onClick: (e: React.MouseEvent) => e.stopPropagation(),
        ...(kind === 'video' ? { playsInline: true } : {}),
      });
    }

    // Download link
    if (ref.url) {
      const sizeStr = ref.size ? ` (${formatSize(ref.size)})` : '';
      return React.createElement('a', {
        href: ref.url,
        target: '_blank',
        rel: 'noopener noreferrer',
        download: ref.field,
        className: 'text-sm text-primary underline underline-offset-4',
      }, `\u2913 Download${sizeStr}`);
    }

    // No URL
    return React.createElement('span', {
      className: 'text-sm text-muted-foreground',
    }, `[${ref.field}]`);
  }

  return React.createElement('span', {
    className: 'text-muted-foreground',
  }, String(value ?? '\u2014'));
}

// ============================================================================
// Form Renderer: File upload
// ============================================================================

function FileUploadInput({ field, config, error, idPrefix }: FormFieldProps) {
  const fid = fieldId(config.name, idPrefix);
  const handleChange = (e: any) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      const maxSize = (config as any).maxSize;
      if (maxSize && file.size > maxSize) {
        alert(`File too large. Max: ${formatSize(maxSize)}, got: ${formatSize(file.size)}`);
        e.target.value = '';
        return;
      }
      field.onChange(file);
    }
  };

  const children: React.ReactNode[] = [
    React.createElement('label', {
      htmlFor: fid,
      className: 'text-sm font-medium',
      key: 'label',
    }, config.label),
    React.createElement('input', {
      id: fid,
      type: 'file',
      accept: (config as any).acceptMimeTypes?.join(',') ?? undefined,
      required: config.required,
      disabled: config.disabled,
      onChange: handleChange,
      ...errorAria(fid, error),
      className: 'block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20',
      key: 'input',
    }),
    error ? React.createElement(React.Fragment, { key: 'error' }, errorMessage(fid, error)) : null,
  ];

  if (config.helpText) {
    children.push(
      React.createElement('p', {
        className: 'text-sm text-muted-foreground',
        key: 'help',
      }, config.helpText),
    );
  }

  if ((config as any).maxSize) {
    children.push(
      React.createElement('p', {
        className: 'text-xs text-muted-foreground',
        key: 'max-size',
      }, `Max size: ${formatSize((config as any).maxSize)}`),
    );
  }

  // Show current content reference
  if (isContentRef(field.value)) {
    const ref = field.value;
    children.push(
      React.createElement('p', {
        className: 'text-xs text-muted-foreground',
        key: 'current',
      },
        ref.url
          ? React.createElement('a', {
              href: ref.url,
              target: '_blank',
              className: 'text-primary underline underline-offset-4',
            }, `Current: ${ref.field}${ref.size ? ` (${formatSize(ref.size)})` : ''}`)
          : `Current: ${ref.field}`,
      ),
    );
  }

  return React.createElement('div', { className: 'space-y-2' }, ...children);
}

// ============================================================================
// Helpers
// ============================================================================

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

// ============================================================================
// Exports
// ============================================================================

/** Cell renderers for content fields (download link, image preview). */
export const contentCellRenderers: RendererEntry<React.ComponentType<CellProps>>[] = [
  {
    tester: (field, ctx) =>
      ctx.mode === 'cell' && (field as any).storageRole === 'content' ? PRIORITY.LIBRARY : -1,
    renderer: ContentCell,
    name: 'ContentCell',
  },
];

/** Form renderers for content fields (file upload). */
export const contentFormRenderers: RendererEntry<React.ComponentType<FormFieldProps>>[] = [
  {
    tester: (field, ctx) =>
      ctx.mode === 'form' && (field as any).storageRole === 'content' ? PRIORITY.LIBRARY : -1,
    renderer: FileUploadInput,
    name: 'FileUploadInput',
  },
];
