/**
 * Form field renderers.
 *
 * Plain HTML elements as starting point — replace with shadcn/ui Input, Select, etc.
 */

import React from 'react';
import { PRIORITY, selectedValue, optionKey, toValueList } from '@zodal/ui';
import type { RendererEntry } from '@zodal/ui';
import type { FormFieldProps } from '../types.js';
import { GhostSlider } from '../components/ghost-slider.js';
import { FieldHistory } from '../components/field-history.js';
import { fieldHistoryOf } from '../history-types.js';
import { TagInput } from './tag-renderers.js';
import { errorAria, errorMessage, fieldId } from '../field-error.js';

/** The history control for a text field, when the context has a store and the config asks for history. */
function historyFor(props: FormFieldProps, fieldRef: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>) {
  const { field, config, context } = props;
  const history = fieldHistoryOf(config);
  if (!context?.history || !history || config.disabled) return null;
  return React.createElement(FieldHistory, {
    history: context.history,
    config: history,
    label: config.label,
    value: field.value,
    onChange: (v: string) => field.onChange(v),
    fieldRef,
  });
}

/**
 * `minLength` / `maxLength` from `FormFieldConfig` (i2mint/zodal#84), read structurally since the
 * `@zodal/ui` this builds against predates them; absent (or not a number) means unconstrained.
 */
function lengthProps(config: object): { minLength?: number; maxLength?: number } {
  const c = config as { minLength?: unknown; maxLength?: unknown };
  const out: { minLength?: number; maxLength?: number } = {};
  if (typeof c.minLength === 'number' && Number.isFinite(c.minLength)) out.minLength = c.minLength;
  if (typeof c.maxLength === 'number' && Number.isFinite(c.maxLength)) out.maxLength = c.maxLength;
  return out;
}

/** Does this value hold a line break? (A text input's value sanitization strips them, gluing the lines.) */
export function hasLineBreak(value: unknown): value is string {
  return typeof value === 'string' && /\r|\n/.test(value);
}

/** The most rows a grown text field shows before it scrolls. */
export const GROWN_TEXT_MAX_ROWS = 8;

/**
 * May this `text` field hold line breaks? Yes unless its `editWidgetOptions` say
 * `keepLineBreaks: false` (read structurally: older `@zodal/ui` configs have no such options).
 */
function keepsLineBreaks(config: object): boolean {
  const options = (config as { editWidgetOptions?: { keepLineBreaks?: unknown } }).editWidgetOptions;
  return options?.keepLineBreaks !== false;
}

/**
 * A single-line text input; with history, the history button sits at its inline end, outside the box.
 *
 * An `<input>` cannot hold a line break (the browser strips it with no space, so `one\ntwo` would
 * become `onetwo`; i2mint/zodal-ui-shadcn#40). So the field grows into a textarea when its value
 * holds one (a history pick, a stored value) or a paste brings one, and stays a textarea while
 * mounted, so deleting the break does not swap the element (and steal focus) mid-edit. A field that
 * must stay one line opts out with `editWidgetOptions: { keepLineBreaks: false }`; a multi-line paste
 * then joins its lines with a space instead of gluing them.
 */
function TextInput(props: FormFieldProps) {
  const { field, config } = props;
  const fid = fieldId(config.name, props.idPrefix);
  const keep = keepsLineBreaks(config);
  const ref = React.useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const [grown, setGrown] = React.useState(() => keep && hasLineBreak(field.value));
  const multiline = keep && (grown || hasLineBreak(field.value));
  // Latched in state (not only derived), so the next render re-binds whatever watches the element.
  React.useEffect(() => { if (multiline && !grown) setGrown(true); }, [multiline, grown]);
  // The caret position a paste asked for, applied once the textarea that replaced the input mounts.
  const caretAfterPaste = React.useRef<number | null>(null);
  React.useLayoutEffect(() => {
    const at = caretAfterPaste.current;
    const el = ref.current;
    if (at === null || !el || el.tagName !== 'TEXTAREA') return;
    caretAfterPaste.current = null;
    el.focus();
    try { el.setSelectionRange(at, at); } catch { /* not a text control */ }
  });
  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData?.getData('text') ?? '';
    if (!hasLineBreak(pasted)) return; // the browser's own paste is right
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    const text = keep ? pasted : pasted.replace(/\s*(?:\r\n|\r|\n)\s*/g, ' ');
    const next = el.value.slice(0, start) + text + el.value.slice(end);
    if (keep) caretAfterPaste.current = start + text.length;
    else {
      const at = start + text.length;
      // The input stays: put the caret after the pasted text once React has written the value.
      setTimeout(() => { try { el.setSelectionRange(at, at); } catch { /* detached */ } }, 0);
    }
    field.onChange(next);
  };
  const history = historyFor(props, ref);
  const common = {
    ref,
    id: fid,
    value: String(field.value ?? ''),
    onChange: (e: any) => field.onChange(e.target.value),
    placeholder: config.placeholder,
    required: config.required,
    disabled: config.disabled,
    ...lengthProps(config),
    ...errorAria(fid, props.error),
  };
  const input = multiline
    ? React.createElement('textarea', {
        ...common,
        rows: Math.min(GROWN_TEXT_MAX_ROWS, String(field.value ?? '').split(/\r\n|\r|\n/).length),
        className: history ? 'min-w-0 flex-1' : 'w-full',
      })
    : React.createElement('input', {
        ...common,
        type: 'text',
        onPaste,
        className: history ? 'min-w-0 flex-1' : undefined,
      });
  return React.createElement('div', null,
    React.createElement('label', { htmlFor: fid }, config.label),
    history ? React.createElement('div', { className: multiline ? 'flex items-start gap-1' : 'flex items-center gap-1' }, input, history) : input,
    errorMessage(fid, props.error),
    config.helpText && React.createElement('p', { className: 'text-sm text-muted-foreground' }, config.helpText),
  );
}

/** Multi-line text (`editWidget: 'textarea'`); with history, the history button sits at its top-right, outside the box. */
function TextareaInput(props: FormFieldProps) {
  const { field, config } = props;
  const fid = fieldId(config.name, props.idPrefix);
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const history = historyFor(props, ref);
  const label = React.createElement('label', { htmlFor: fid }, config.label);
  return React.createElement('div', null,
    history ? React.createElement('div', { className: 'flex items-end justify-between gap-1' }, label, history) : label,
    React.createElement('textarea', {
      ref,
      id: fid,
      value: String(field.value ?? ''),
      onChange: (e: any) => field.onChange(e.target.value),
      placeholder: config.placeholder,
      required: config.required,
      disabled: config.disabled,
      ...lengthProps(config),
      ...errorAria(fid, props.error),
      className: 'w-full',
    }),
    errorMessage(fid, props.error),
    config.helpText && React.createElement('p', { className: 'text-sm text-muted-foreground' }, config.helpText),
  );
}

function NumberInput({ field, config, error, idPrefix }: FormFieldProps) {
  const fid = fieldId(config.name, idPrefix);
  // The value the box was emptied of. A host that does not take "no value" gives it again: it must not come back
  // under what is being typed (57 emptied, then 1.5, would read 571.5), only once the field is left.
  const [emptiedOf, setEmptiedOf] = React.useState<{ value: unknown } | null>(null);
  const isEmptied = emptiedOf !== null && Object.is(emptiedOf.value, field.value);
  return React.createElement('div', null,
    React.createElement('label', { htmlFor: fid }, config.label),
    React.createElement('input', {
      id: fid,
      type: 'number',
      value: isEmptied ? '' : field.value ?? '',
      // Empty too while it holds no number yet (`-`): no value, where `Number('')` would be 0.
      onChange: (e: any) => {
        const isEmpty = e.target.value === '';
        setEmptiedOf(isEmpty ? { value: field.value } : null);
        field.onChange(isEmpty ? undefined : Number(e.target.value));
      },
      onBlur: () => setEmptiedOf(null),
      required: config.required,
      disabled: config.disabled,
      ...errorAria(fid, error),
    }),
    errorMessage(fid, error),
  );
}

function CheckboxInput({ field, config, error, idPrefix }: FormFieldProps) {
  const fid = fieldId(config.name, idPrefix);
  return React.createElement('div', null,
    React.createElement('label', null,
      React.createElement('input', {
        type: 'checkbox',
        className: 'accent-primary',
        checked: Boolean(field.value),
        onChange: (e: any) => field.onChange(e.target.checked),
        disabled: config.disabled,
        ...errorAria(fid, error),
      }),
      ' ',
      config.label,
    ),
    errorMessage(fid, error),
  );
}

function SelectInput({ field, config, error, idPrefix }: FormFieldProps) {
  const fid = fieldId(config.name, idPrefix);
  return React.createElement('div', null,
    React.createElement('label', { htmlFor: fid }, config.label),
    React.createElement('select', {
      id: fid,
      value: optionKey(config, field.value),
      onChange: (e: any) => {
        // A numeric or boolean choice stays a number or boolean; the placeholder clears an optional field.
        field.onChange(selectedValue(config, e.target.value));
      },
      required: config.required,
      disabled: config.disabled,
      ...errorAria(fid, error),
    },
      React.createElement('option', { value: '' }, `Select ${config.label}...`),
      ...(config.options ?? []).map(opt =>
        React.createElement('option', { key: opt.value, value: opt.value }, opt.label)
      ),
    ),
    errorMessage(fid, error),
  );
}

function DateInput({ field, config, error, idPrefix }: FormFieldProps) {
  const fid = fieldId(config.name, idPrefix);
  // An Invalid Date has no ISO form (toISOString throws): show an empty picker instead.
  const dateValue = field.value instanceof Date
    ? (isNaN((field.value as Date).getTime()) ? '' : (field.value as Date).toISOString().split('T')[0])
    : String(field.value ?? '');

  return React.createElement('div', null,
    React.createElement('label', { htmlFor: fid }, config.label),
    React.createElement('input', {
      id: fid,
      type: 'date',
      value: dateValue,
      onChange: (e: any) => field.onChange(e.target.value === '' ? undefined : new Date(e.target.value)),
      required: config.required,
      disabled: config.disabled,
      ...errorAria(fid, error),
    }),
    errorMessage(fid, error),
  );
}

/** Text that is a whole number, so `BigInt(text)` cannot throw. */
const INTEGER_TEXT = /^-?\d+$/;

/**
 * A bigint as digits. The text being typed is kept locally, so an intermediate state
 * (`-`, an empty box) is not written back; only a whole number reaches `onChange`, as a bigint.
 */
function BigIntInput({ field, config, error, idPrefix }: FormFieldProps) {
  const fid = fieldId(config.name, idPrefix);
  const external = typeof field.value === 'bigint' || typeof field.value === 'number' ? String(field.value) : '';
  const [text, setText] = React.useState(external);
  // A value set from outside (a reset, a loaded record) replaces what was typed.
  React.useEffect(() => {
    const typed = INTEGER_TEXT.test(text.trim()) ? BigInt(text.trim()).toString() : '';
    if (typed !== external) setText(external);
  }, [external]);
  const valid = text === '' || INTEGER_TEXT.test(text.trim());
  return React.createElement('div', null,
    React.createElement('label', { htmlFor: fid }, config.label),
    React.createElement('input', {
      id: fid,
      type: 'text',
      inputMode: 'numeric',
      value: text,
      ...errorAria(fid, error),
      // Text that is not a whole number is invalid whatever the host says.
      ...(valid ? {} : { 'aria-invalid': true as const }),
      onChange: (e: any) => {
        const next: string = e.target.value;
        setText(next);
        if (INTEGER_TEXT.test(next.trim())) field.onChange(BigInt(next.trim()));
        else if (next.trim() === '') field.onChange(undefined);
      },
      placeholder: config.placeholder,
      required: config.required,
      disabled: config.disabled,
    }),
    errorMessage(fid, error),
    config.helpText && React.createElement('p', { className: 'text-sm text-muted-foreground' }, config.helpText),
  );
}

/** A Map as an object when every key can be a property name, else as its [key, value] pairs. */
function mapForJson(map: Map<unknown, unknown>): unknown {
  return [...map.keys()].every((k) => typeof k === 'string' || typeof k === 'number')
    ? Object.fromEntries(map)
    : [...map.entries()];
}

/** A value as one line of text: JSON for structured values, so `{a: 1}` never shows as `[object Object]`. */
function displayValue(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  if (value instanceof Set) return displayValue([...value]);
  if (value instanceof Map) return displayValue(mapForJson(value));
  if (typeof value === 'function') return `[function ${value.name || 'anonymous'}]`;
  if (typeof value !== 'object') return String(value);
  try {
    return JSON.stringify(value, function (key, v) {
      // JSON.stringify has already called a Date's toJSON (which throws when invalid): read the original.
      const original = key === '' ? v : (this as any)[key];
      if (original instanceof Date) return isNaN(original.getTime()) ? 'Invalid Date' : original.toISOString();
      if (typeof v === 'bigint') return String(v);
      if (typeof v === 'symbol') return String(v);
      if (typeof v === 'function') return `[function ${v.name || 'anonymous'}]`;
      if (v instanceof Set) return [...v];
      if (v instanceof Map) return mapForJson(v);
      return v;
    });
  } catch {
    return String(value);
  }
}

/** Chips for a set of plain values. A set holding objects or dates is shown read-only: typed text is no value for it. */
function SetInput(props: FormFieldProps) {
  const plain = toValueList(props.field.value).every((v) => v === null || typeof v !== 'object');
  return React.createElement(plain ? TagInput : ReadOnlyInput, props);
}

/**
 * Fallback for a field type with no form renderer of its own (object, map, record, ...).
 * Read-only: an editable text box would write a string into a field of another type.
 */
function ReadOnlyInput({ field, config, error, idPrefix }: FormFieldProps) {
  const fid = fieldId(config.name, idPrefix);
  return React.createElement('div', null,
    React.createElement('label', { htmlFor: fid }, config.label),
    React.createElement('input', {
      id: fid,
      type: 'text',
      value: displayValue(field.value),
      readOnly: true,
      ...errorAria(fid, error),
    }),
    errorMessage(fid, error),
    config.helpText && React.createElement('p', { className: 'text-sm text-muted-foreground' }, config.helpText),
  );
}

/** Default slider bounds when the form config carries none. */
export const SLIDER_DEFAULTS = { min: 0, max: 100, step: 1 } as const;

/**
 * The bounds and step a slider uses. `FormFieldConfig` does not carry them yet (i2mint/zodal#43
 * proposes `bounds` and `step`, the shape `FilterFieldConfig.bounds` already has), so they are
 * read structurally when present, else the defaults.
 */
export function sliderRange(config: object): { min: number; max: number; step: number } {
  const c = config as { bounds?: { min?: number; max?: number }; step?: number; min?: number; max?: number };
  const pick = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  return {
    min: pick(c.bounds?.min ?? c.min, SLIDER_DEFAULTS.min),
    max: pick(c.bounds?.max ?? c.max, SLIDER_DEFAULTS.max),
    step: pick(c.step, SLIDER_DEFAULTS.step),
  };
}

/** A bounded number as a slider with a ghost thumb; the form value is written on commit. */
function SliderInput({ field, config, error, idPrefix }: FormFieldProps) {
  const fid = fieldId(config.name, idPrefix);
  const { min, max, step } = sliderRange(config);
  const saved = typeof field.value === 'number' ? field.value : Number(field.value ?? min);
  const committed = Number.isFinite(saved) ? saved : min;
  const [live, setLive] = React.useState(committed);
  // A new value from outside (reset, load) replaces the one being shown.
  React.useEffect(() => setLive(committed), [committed]);
  const labelId = `${fid}-label`;
  return React.createElement('div', null,
    React.createElement('label', { id: labelId, htmlFor: fid }, config.label),
    React.createElement('div', { className: 'flex items-center gap-3' },
      React.createElement(GhostSlider, {
        id: fid,
        name: config.name,
        value: live,
        min,
        max,
        step,
        disabled: config.disabled,
        'aria-labelledby': labelId,
        ...errorAria(fid, error),
        onValueChange: setLive,
        onValueCommit: (v: number) => field.onChange(v),
      }),
      React.createElement('output', { htmlFor: fid, className: 'w-12 text-right text-sm tabular-nums' }, String(live)),
    ),
    errorMessage(fid, error),
    config.helpText && React.createElement('p', { className: 'text-sm text-muted-foreground' }, config.helpText),
  );
}

export const formRenderers: RendererEntry<React.ComponentType<FormFieldProps>>[] = [
  // Fallback: shown, never edited, for any type without its own form renderer
  {
    tester: (_, ctx) => ctx.mode === 'form' ? PRIORITY.FALLBACK : -1,
    renderer: ReadOnlyInput,
    name: 'ReadOnlyInput (fallback)',
  },
  // String
  {
    tester: (field, ctx) => ctx.mode === 'form' && field.zodType === 'string' ? PRIORITY.DEFAULT : -1,
    renderer: TextInput,
    name: 'TextInput',
  },
  // editWidget: 'textarea' on a string (multi-line text: `description`, `notes`... or declared), above the plain text input
  {
    // Only free text: the name heuristic also marks a `notes` array or a `description` enum 'textarea'.
    tester: (field, ctx) =>
      ctx.mode === 'form' && field.editWidget === 'textarea' && field.zodType === 'string' && field.storageRole !== 'content' ? PRIORITY.LIBRARY : -1,
    renderer: TextareaInput,
    name: 'TextareaInput',
  },
  // Number
  {
    tester: (field, ctx) => ctx.mode === 'form' && ['number', 'int', 'float'].includes(field.zodType) ? PRIORITY.DEFAULT : -1,
    renderer: NumberInput,
    name: 'NumberInput',
  },
  // Boolean
  {
    tester: (field, ctx) => ctx.mode === 'form' && field.zodType === 'boolean' ? PRIORITY.DEFAULT : -1,
    renderer: CheckboxInput,
    name: 'CheckboxInput',
  },
  // Closed choice (enum, literal, union of literals): the form config says `select`, see formFieldAffordance (@zodal/ui). `choice` rather than closedChoice(): a name heuristic may set a free-text editWidget on an enum, which must still be a select
  {
    tester: (field, ctx) => ctx.mode === 'form' && (field.editWidget === 'select' || field.choice === 'single') ? PRIORITY.DEFAULT + 1 : -1, // +1: wins the tie with the plain inputs registered before it (curated choices on a string, number or boolean)
    renderer: SelectInput,
    name: 'SelectInput',
  },
  // BigInt
  {
    tester: (field, ctx) => ctx.mode === 'form' && field.zodType === 'bigint' ? PRIORITY.DEFAULT : -1,
    renderer: BigIntInput,
    name: 'BigIntInput',
  },
  // editWidget: 'slider' (a bounded number), above the type-based inputs
  {
    tester: (field, ctx) => ctx.mode === 'form' && field.editWidget === 'slider' ? PRIORITY.LIBRARY : -1,
    renderer: SliderInput,
    name: 'SliderInput',
  },
  // Date
  {
    tester: (field, ctx) => ctx.mode === 'form' && field.zodType === 'date' ? PRIORITY.DEFAULT : -1,
    renderer: DateInput,
    name: 'DateInput',
  },
  // Array fields ('tags' form fields), unless another widget is declared; an
  // explicit `editWidget: 'tags'` asks for this widget on any field.
  {
    tester: (field, ctx) => {
      if (ctx.mode !== 'form') return -1;
      const widget = (field as any).editWidget;
      if (widget === 'tags') return PRIORITY.OVERRIDE;
      return field.zodType === 'array' && !widget ? PRIORITY.DEFAULT : -1;
    },
    renderer: TagInput,
    name: 'TagInput',
  },
  {
    tester: (field, ctx) => ctx.mode === 'form' && field.zodType === 'set' && !(field as any).editWidget ? PRIORITY.DEFAULT : -1,
    renderer: SetInput,
    name: 'SetInput',
  },
];
