/**
 * Filter widget renderers.
 */

import React from 'react';
import { PRIORITY } from '@zodal/ui';
import type { RendererEntry } from '@zodal/ui';
import type { FilterFieldProps } from '../types.js';
import { GhostRangeSliderField, type RangeValue } from '../components/ghost-range-slider.js';
import { linearScale, quantileScale, type SliderScale } from '../components/slider-scale.js';
import { ChipFilter, ChipFilterAll } from './tag-renderers.js';

function TextFilter({ field, config }: FilterFieldProps) {
  return React.createElement('input', {
    type: 'text',
    value: String(field.value ?? ''),
    onChange: (e: any) => field.onChange(e.target.value),
    placeholder: `Filter ${config.label}...`,
  });
}

function SelectFilter({ field, config }: FilterFieldProps) {
  return React.createElement('select', {
    value: String(field.value ?? ''),
    onChange: (e: any) => field.onChange(e.target.value || undefined),
  },
    React.createElement('option', { value: '' }, `All ${config.label}`),
    ...(config.options ?? []).map(opt =>
      React.createElement('option', { key: opt.value, value: opt.value }, opt.label)
    ),
  );
}

/** `yyyy-mm-dd` (UTC) for a date filter bound held as a Date or epoch ms; '' when unset. */
function toDateInput(v: unknown): string {
  if (v == null || v === '') return '';
  const d = v instanceof Date ? v : new Date(v as number | string);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

/** A date bound (Date, epoch ms or ISO string) as the `min`/`max` of a date input. */
function toDateBound(v: unknown): string | undefined {
  return v == null ? undefined : toDateInput(v) || undefined;
}

function RangeFilter({ field, config }: FilterFieldProps) {
  const [min, max] = Array.isArray(field.value) ? field.value : [undefined, undefined];
  if (config.zodType === 'date') {
    // Dates in, dates out (i2mint/zodal#105): the filter value holds Date objects, never ms.
    const read = (s: string) => (s ? new Date(`${s}T00:00:00.000Z`) : undefined);
    const b = config.bounds as { min?: unknown; max?: unknown } | undefined;
    return React.createElement('div', { style: { display: 'flex', gap: '4px' } },
      React.createElement('input', {
        type: 'date',
        'aria-label': `${config.label} from`,
        value: toDateInput(min),
        min: toDateBound(b?.min),
        max: toDateBound(b?.max),
        onChange: (e: any) => field.onChange([read(e.target.value), max]),
      }),
      React.createElement('input', {
        type: 'date',
        'aria-label': `${config.label} to`,
        value: toDateInput(max),
        min: toDateBound(b?.min),
        max: toDateBound(b?.max),
        onChange: (e: any) => field.onChange([min, read(e.target.value)]),
      }),
    );
  }
  return React.createElement('div', { style: { display: 'flex', gap: '4px' } },
    React.createElement('input', {
      type: 'number',
      value: min ?? '',
      placeholder: 'Min',
      min: config.bounds?.min,
      max: config.bounds?.max,
      onChange: (e: any) => field.onChange([e.target.value ? Number(e.target.value) : undefined, max]),
    }),
    React.createElement('input', {
      type: 'number',
      value: max ?? '',
      placeholder: 'Max',
      min: config.bounds?.min,
      max: config.bounds?.max,
      onChange: (e: any) => field.onChange([min, e.target.value ? Number(e.target.value) : undefined]),
    }),
  );
}

/**
 * The scale a range-slider filter uses, read from its config: `quantiles` (the data's
 * percentiles, see `quantilesOf`) give a percentile-laid-out track; otherwise `bounds` give a
 * linear one. `FilterFieldConfig` does not carry `quantiles` yet (a typed field is proposed in
 * i2mint/zodal), so it is read the way `sliderRange` reads form bounds. Null when neither is
 * usable (unusable quantiles fall back to the bounds rather than break the filter panel).
 */
export function rangeSliderScale(config: object): SliderScale | null {
  const c = config as { quantiles?: number[]; bounds?: { min?: number; max?: number } };
  if (Array.isArray(c.quantiles) && c.quantiles.length >= 2) {
    try {
      return quantileScale(c.quantiles);
    } catch {
      /* unsorted or non-finite: try the bounds */
    }
  }
  if (c.bounds?.min !== undefined && c.bounds?.max !== undefined) return linearScale(c.bounds.min, c.bounds.max);
  return null;
}

const INTEGER_TYPES = new Set(['int', 'bigint']);

/** A range filter as a two-thumb slider plus two number fields; the filter is written on commit. */
function RangeSliderFilter({ field, config }: FilterFieldProps) {
  // A date range is entered as dates (its slider would label the track in raw milliseconds).
  const scale = React.useMemo(() => (config.zodType === 'date' ? null : rangeSliderScale(config)), [config]);
  const committed: RangeValue = Array.isArray(field.value) ? [field.value[0], field.value[1]] : [undefined, undefined];
  const [preview, setPreview] = React.useState<RangeValue | null>(null);
  // A new filter value (a commit landing, or an external reset) ends any preview.
  const committedKey = JSON.stringify(committed);
  React.useEffect(() => setPreview(null), [committedKey]);
  if (!scale) return React.createElement(RangeFilter, { field, config });
  const step = (config as { step?: number }).step;
  const round = INTEGER_TYPES.has(config.zodType)
    ? Math.round
    : step
      ? (v: number) => Math.round(v / step) * step
      : undefined;
  return React.createElement(GhostRangeSliderField, {
    value: preview ?? committed,
    scale,
    round,
    onValueChange: setPreview,
    onValueCommit: (v: RangeValue) => {
      setPreview(null);
      field.onChange([v[0], v[1]]);
    },
    label: config.label,
    lowLabel: `${config.label} minimum`,
    highLabel: `${config.label} maximum`,
    lowInputLabel: `${config.label} from`,
    highInputLabel: `${config.label} to`,
  });
}

function BooleanFilter({ field, config }: FilterFieldProps) {
  return React.createElement('select', {
    value: field.value === true ? 'true' : field.value === false ? 'false' : '',
    onChange: (e: any) => {
      const v = e.target.value;
      field.onChange(v === 'true' ? true : v === 'false' ? false : undefined);
    },
  },
    React.createElement('option', { value: '' }, `All`),
    React.createElement('option', { value: 'true' }, 'Yes'),
    React.createElement('option', { value: 'false' }, 'No'),
  );
}

/**
 * Field types a free-text filter value can express. Other types (object, record, map, union,
 * bigint, ...) get no fallback filter: unless a specific filter renderer matches them (e.g.
 * `RangeFilter` for a bigint inferred as `range`), `resolve` returns null.
 * Collections (array, set, tuple) are included because their inferred filter, `contains`,
 * tests membership of one value.
 */
const TEXT_FILTERABLE_TYPES = new Set([
  'string', 'number', 'int', 'float', 'date', 'enum', 'literal', 'boolean', 'array', 'set', 'tuple',
]);

export const filterRenderers: RendererEntry<React.ComponentType<FilterFieldProps>>[] = [
  // Fallback: text filter, for the types a text value can express
  {
    tester: (field, ctx) => ctx.mode === 'filter' && TEXT_FILTERABLE_TYPES.has(field.zodType) ? PRIORITY.FALLBACK : -1,
    renderer: TextFilter,
    name: 'TextFilter (fallback)',
  },
  // Search filter
  {
    tester: (field, ctx) => ctx.mode === 'filter' && (field as any).filterable === 'search' ? PRIORITY.DEFAULT : -1,
    renderer: TextFilter,
    name: 'TextFilter',
  },
  // Select filter
  {
    tester: (field, ctx) => ctx.mode === 'filter' && (field as any).filterable === 'select' ? PRIORITY.DEFAULT : -1,
    renderer: SelectFilter,
    name: 'SelectFilter',
  },
  // MultiSelect filter
  {
    tester: (field, ctx) => ctx.mode === 'filter' && (field as any).filterable === 'multiSelect' ? PRIORITY.DEFAULT : -1,
    renderer: SelectFilter,
    name: 'MultiSelectFilter',
  },
  // Range filter as a two-thumb slider: opt in with filterWidget (or editWidget) 'range-slider'
  {
    tester: (field, ctx) =>
      ctx.mode === 'filter' &&
      (field as any).filterable === 'range' &&
      ((field as any).filterWidget ?? (field as any).editWidget) === 'range-slider'
        ? PRIORITY.LIBRARY
        : -1,
    renderer: RangeSliderFilter,
    name: 'RangeSliderFilter',
  },
  // Range filter
  {
    tester: (field, ctx) => ctx.mode === 'filter' && (field as any).filterable === 'range' ? PRIORITY.DEFAULT : -1,
    renderer: RangeFilter,
    name: 'RangeFilter',
  },
  // Boolean filter
  {
    tester: (field, ctx) => ctx.mode === 'filter' && field.zodType === 'boolean' ? PRIORITY.DEFAULT : -1,
    renderer: BooleanFilter,
    name: 'BooleanFilter',
  },
  // `contains` on an array is element membership; on a string it is a substring
  // match, which stays with the text filter.
  {
    tester: (field, ctx) =>
      ctx.mode === 'filter' && (field as any).filterable === 'contains' && field.zodType === 'array' ? PRIORITY.DEFAULT : -1,
    renderer: ChipFilter,
    name: 'ChipFilter',
  },
  // `containsAll` on an array: the same chips, every selected value required (AND).
  {
    tester: (field, ctx) =>
      ctx.mode === 'filter' && (field as any).filterable === 'containsAll' && field.zodType === 'array' ? PRIORITY.DEFAULT : -1,
    renderer: ChipFilterAll,
    name: 'ChipFilterAll',
  },
];
