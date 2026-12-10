/**
 * A form field's validation message (`FieldRenderProps.error`): the attributes that mark the
 * control invalid and point at the message, and the message itself. Every form renderer here
 * uses these two, so the markup is the same everywhere (i2mint/zodal-ui-shadcn#38).
 */

import React from 'react';

/** The id of a field's error message. */
export const fieldErrorId = (name: string): string => `${name}-error`;

/** Spread on the control: `aria-invalid` and a link to the message; nothing without an error. */
export function errorAria(name: string, error: string | undefined, describedBy?: string) {
  const ids = [describedBy, error ? fieldErrorId(name) : undefined].filter(Boolean).join(' ');
  return {
    ...(error ? { 'aria-invalid': true as const } : {}),
    ...(ids ? { 'aria-describedby': ids } : {}),
  };
}

/** The message under the control, or `null`. */
export function errorMessage(name: string, error: string | undefined): React.ReactElement | null {
  return error
    ? React.createElement('p', { id: fieldErrorId(name), role: 'alert', className: 'text-sm text-destructive', 'data-role': 'field-error' }, error)
    : null;
}
