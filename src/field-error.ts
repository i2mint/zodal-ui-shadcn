/**
 * A form field's validation message (`FieldRenderProps.error`): the attributes that mark the
 * control invalid and point at the message, and the message itself. Every form renderer here
 * uses these two, so the markup is the same everywhere (i2mint/zodal-ui-shadcn#38).
 */

import React from 'react';

/** The id of a field's error message. */
export const fieldErrorId = (name: string): string => `${name}-error`;

/** The element id of the field `name`, under a fieldset's `idPrefix`. */
export const fieldId = (name: string, idPrefix?: string): string => `${idPrefix ?? ''}${name}`;

/** Spread on the control: `aria-invalid` and a link to the message; nothing without an error. */
export function errorAria(name: string, error: string | undefined, describedBy?: string) {
  const ids = [describedBy, error ? fieldErrorId(name) : undefined].filter(Boolean).join(' ');
  return {
    ...(error ? { 'aria-invalid': true as const } : {}),
    ...(ids ? { 'aria-describedby': ids } : {}),
  };
}

/**
 * The message under the control, or `null`. Not a live region: the control points at it
 * (`aria-describedby`), so it is read when the control is reached, and a form submitted with
 * several errors does not announce them all at once. A form that wants an announcement on
 * submit moves focus to its first invalid control, or announces a summary.
 */
export function errorMessage(name: string, error: string | undefined): React.ReactElement | null {
  return error
    ? React.createElement('p', { id: fieldErrorId(name), className: 'text-sm text-destructive', 'data-role': 'field-error' }, error)
    : null;
}

/**
 * Move focus to the first invalid control under `root` (a form) that can take it, so its message
 * is read: call it when a submit fails. A fieldset with an error of its own takes focus too. Field messages are not live regions (one announcement, not one per field).
 * Returns the control focused, or `null` when none is invalid.
 */
export function focusFirstInvalid(root: ParentNode): HTMLElement | null {
  const candidates = root.querySelectorAll<HTMLElement>(
    'input[aria-invalid="true"], select[aria-invalid="true"], textarea[aria-invalid="true"], [tabindex][aria-invalid="true"]',
  );
  // The first that takes focus: a disabled or hidden control does not, and the next is tried.
  for (const control of candidates) {
    control.focus();
    const active = control.ownerDocument.activeElement;
    if (active === control || control.contains(active)) return control; // a composite may hand focus to a child
  }
  return null;
}
