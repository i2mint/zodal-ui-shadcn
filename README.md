# zodal-ui-shadcn

zodal UI renderer package for shadcn/ui components. Provides concrete React components that consume zodal's headless configuration objects (`ColumnConfig`, `FormFieldConfig`, `FilterFieldConfig`) and render them using shadcn/ui primitives.

## Install

```bash
npm install @zodal/ui-shadcn
# peer dependencies
npm install @zodal/core @zodal/ui react react-dom
```

## Quick Start

```typescript
import { createShadcnRegistry } from '@zodal/ui-shadcn';

// Create a registry pre-loaded with all renderers. Build it once (module scope or memoised),
// not inside a render: each call makes new component identities, which remount. It is a
// `defineRendererSet` renderer set: options (none yet) all have defaults and `registry.options`
// holds the resolved ones.
const registry = createShadcnRegistry();

// Resolve a component for a field
const CellComponent = registry.resolve(field, { mode: 'cell' });
const FormComponent = registry.resolve(field, { mode: 'form' });
const FilterComponent = registry.resolve(field, { mode: 'filter' });

// Debug: see all renderer scores for a field
const scores = registry.explain(field, { mode: 'cell' });
console.table(scores);
```

## Supported Renderers

### Cell Renderers (table display)

| Renderer | Zod Type | Description |
|----------|----------|-------------|
| `TextCell` | `string`, and any type without its own cell (fallback) | Plain text, optional truncation |
| `NumberCell` | `number`, `int`, `float` | Formatted numbers |
| `BooleanCell` | `boolean` | Checkmark / cross |
| `DateCell` | `date` | Localized date string |
| `BadgeCell` | `enum` | Inline badge with variant |
| `ArrayCell` | `array` and `set` | Chips, the first 3 shown, then a "+N" chip naming the rest |
| `CurrencyCell` | number + `displayFormat: 'currency'` | USD currency format |

### Form Renderers (data entry)

| Renderer | Zod Type | Description |
|----------|----------|-------------|
| `TextInput` | `string` | Text input with label + help text; a history button when the field has history |
| `TextareaInput` | `string` + `editWidget: 'textarea'` | Multi-line text (`description`, `notes`... or declared); a history button when the field has history |
| `ReadOnlyInput` | any type without its own form renderer (fallback) | Read-only text showing the value (JSON for structured values), so a field of another type is never overwritten with a string |
| `NumberInput` | `number`, `int`, `float` | Numeric input |
| `CheckboxInput` | `boolean` | Checkbox with label |
| `SelectInput` | `enum` | Dropdown select |
| `DateInput` | `date` | Date picker |
| `FieldsetInput` | `editWidget: 'fieldset'` (options forms) | A nested object's fields inside a `<fieldset>` |
| `PasswordInput` | `editWidget: 'password'` (options forms) | Masked; never prefilled from a stored value |
| `CodeNote` | `editWidget: 'code'` (options forms) | "Supplied in code" note, never an input |
| `SetInput` | `set` | `TagInput`, writing a `Set`; read-only when the set holds objects or dates |
| `TagInput` | `array` (`type: 'tags'`), or `editWidget: 'tags'` | Chip input: add with Enter or comma, remove with Backspace or a chip's button; options or `context.suggest` |

### Filter Renderers (data filtering)

| Renderer | Filter Type | Description |
|----------|-------------|-------------|
| `TextFilter` | `search`; fallback for other filter types on scalar, enum, date and collection (array, set, tuple) fields | Text search input |
| `SelectFilter` | `select`, `multiSelect` | Dropdown filter |
| `RangeFilter` | `range` | Min/max numeric range |
| `BooleanFilter` | `boolean` | Yes/No/All dropdown |
| `ChipFilter` | `contains` on an `array` | Toggle chips ("Tags is any of"), or a type-ahead when options are many or absent; emits `arrayContainsAny`; AND (like `ChipFilterAll`) when the field's filter type is `containsAll` |
| `ChipFilterAll` | `containsAll` on an `array` | The same chips ("Tags has all of"); every selected value must be present (AND). Emits one `arrayContains` per chip under `and` (a single chip is the bare condition), like `@zodal/ui-vanilla`; read it back with `fromContainsAllFilter` |

## Tag fields

An array field gets chips in all three modes, a `set` field in forms and tables: `TagInput` in forms (`toFormConfig` gives it `type: 'tags'`), `ChipFilter` for its `contains` filter, and `ArrayCell` (chips with "+N") in tables. Pass the render context to the component so `context.suggest` reaches it:

```tsx
import { toFormConfig } from '@zodal/ui';
import type { SuggestionSource } from '@zodal/ui';
import { createShadcnRegistry } from '@zodal/ui-shadcn';

const registry = createShadcnRegistry();

// Where suggestions come from: values already used, a zodal-groups vocabulary, an endpoint.
const suggest: SuggestionSource = async (query, field, { signal, limit } = {}) => {
  const res = await fetch(`/api/${field}?q=${encodeURIComponent(query)}&limit=${limit}`, { signal });
  return res.json(); // [{ value, label }]
};

function ItemForm({ collection, item, setItem }) {
  return toFormConfig(collection).map((config) => {
    const context = { mode: 'form' as const, suggest };
    const Field = registry.resolve(collection.fieldAffordances[config.name], context)!;
    const field = { value: item[config.name], onChange: (v: unknown) => setItem({ ...item, [config.name]: v }) };
    return <Field key={config.name} field={field} config={config} context={context} />;
  });
}
```

- **Keyboard**: Enter or comma adds the draft; Backspace on an empty input removes the last chip; arrow keys move through suggestions, Enter picks one, Escape closes the list; every chip has a remove button in the tab order. Pasting `a, b, c` adds three tags in one change.
- **Vocabulary**: with `allowCreate: false` (a closed vocabulary) only `options` can be added and the first match is highlighted; free text is refused and stays in the input. Otherwise `context.suggest` is asked (debounced, the previous request aborted through its `AbortSignal`, stale results dropped, a loading state shown, at most `limit` results, the pending request cancelled on unmount), or `options` are matched locally, or the input takes free text.
- **Values**: duplicates are refused; an option's `raw` is written back, so a numeric vocabulary stays numeric. The inputs are controlled: they show `field.value` and report through `field.onChange`.
- **Accessibility**: ARIA 1.2 combobox (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`) over a `role="listbox"`; a polite live region announces adds, removes and refusals.
- **Typed text is never lost**: a refusal, a failed suggestion request and a blur all leave the draft in place.

The filter emits a ready `FilterExpression` condition, `{ field, operator: 'arrayContainsAny', value: [...] }`, or `undefined` when nothing is selected. It always uses `arrayContainsAny` (OR within the field, said on screen as "is any of"): for one value it equals `arrayContains`, and the value keeps one shape as chips come and go. Combine several fields' conditions with `{ and: [...] }`. `fromContainsFilter(value)` reads a selection back.

Settings (debounce, limit, visible chips, the toggle/type-ahead threshold, every message for i18n) go through the factories `createTagInput`, `createChipFilter` and `createChipCell`, registered at a higher priority:

```typescript
import { PRIORITY } from '@zodal/ui';
import { createTagInput } from '@zodal/ui-shadcn';

registry.register({
  tester: (field, ctx) => ctx.mode === 'form' && field.zodType === 'array' ? PRIORITY.APP : -1,
  renderer: createTagInput({ debounceMs: 300, limit: 8, messages: { added: (l) => `${l} ajouté` } }),
  name: 'TagInput (French)',
});
```

Add `|| field.zodType === 'set'` to the tester for `set` fields too.

Form and filter components take `{ field: { value, onChange }, config, context?, affordance? }`: `@zodal/ui`'s `FieldRenderProps` with `field` kept as the value binding this package has always used (its `affordance` moves to `affordance`), so existing call sites keep working.

Each fallback matches only its own mode, so a form or a filter never resolves to a table cell. Other types (object, record, map, union, `bigint`, ...) have no fallback filter: unless a specific filter matches (a `bigint` inferred as `range` gets `RangeFilter`), `registry.resolve(field, { mode: 'filter' })` returns `null`.

## Collection views: a list or a grid, grouped and collapsible

`CollectionView` draws the whole collection from a `ViewConfig` (`toViewConfig(collection, 'list' | 'grid')` in `@zodal/ui`): list rows or grid cards showing each item's image, label, badges and secondary text, bucketed into groups whose headers collapse and expand when the collection declares `groupBy.collapsible`.

```tsx
import { toViewConfig } from '@zodal/ui';
import { CollectionView } from '@zodal/ui-shadcn';

const view = toViewConfig(instruments, 'grid');
const { collapsedGroups, expandedGroups } = viewState;   // from createViewStateStore(...).get()

<CollectionView
  items={items} config={view}
  collapsedGroups={collapsedGroups} expandedGroups={expandedGroups}
  onToggleGroup={(id) => viewStore.toggleGroup(id)}      // persist the collapse
  onOperation={(op, item) => run(op.name, item)}         // edit, delete, declared item operations
  selectedIds={selectedIds} onSelect={(id, on) => select(id, on)}
  onCollectionOperation={(op, selected) => run(op.name, selected)}
/>
```

`ListItem` and `GridCard` draw one item; `renderValue` lets a registry cell component draw a field. A header click toggles its group at once and calls `onToggleGroup`; new `collapsedGroups` / `expandedGroups` props take over. Plain HTML with Tailwind classes, like the other renderers here.

`ViewConfig` and `groupItems` come from `@zodal/ui` (re-exported here); any object of that shape works, including one built by hand. `CollectionView` draws `list` and `grid` configs; a `kanban` config is refused by its prop type.

## Views, selection, bulk actions and the Trash

Presentational components for the views / selection / trash model (types in `@zodal/core`, `withTrash` in `@zodal/store`); they take plain props and handlers, and every press has the feedback behaviour above.

```tsx
import { ViewSwitcher, SelectionBanner, ActionBar, TrashView } from '@zodal/ui-shadcn';

<>
  <ViewSwitcher views={views} activeId={active} modified={dirty} onSelect={setView} onSaveAs={saveAs} onRevert={revert} />
  <SelectionBanner selectedShown={20} shown={20} totalMatching={340} onSelectAllMatching={all} onClear={clear} />
  <ActionBar count={12} actions={[{ name: 'add', label: 'Add', past: 'added', eligible: 9, refusedReason: 'no file' }]} onAction={run} />
  <TrashView items={trashed} retentionDays={30} onRestore={restore} onPurge={purge} onEmptyTrash={empty} />
</>
```

- **ViewSwitcher** picks chips (up to 5 views), a menu with pinned views first (6 to 15) or a list (more, or nested views); override with `presentation`. The Modified badge appears with Save (saved views only), Save as and Revert.
- **Selection**: `SelectAllCheckbox` (indeterminate), `RowCheckbox` (a shift-click reports `range: true`; `shiftRangeIds` gives the ids), `useLongPress` for select mode on touch, and `SelectionBanner` ("All 340 matching selected").
- **ActionBar** (deprecated: use `SelectionBar`, which now takes `eligible` / `past` / `refusedReason` / `confirmWithCount` on an operation and draws the same refusal line and confirmation; `ActionBar` is a thin alias over it) shows the count and the bulk actions; refusals show before the click ("3 of 12 can't be added: no file"); `confirm: true` asks with the count (Cancel, Escape; a double-click cannot confirm), for actions an Undo cannot take back. Touch targets grow to 44 px under a coarse pointer.
- **TrashView**: Restore (no confirmation), Delete permanently and Empty Trash (both confirm, with the count), the retention note and days left per item.

## Slider with a ghost thumb

A number field declared with `editWidget: 'slider'` renders as `GhostSlider`: a range input that, while the person drags, leaves a ghost thumb at the saved value (the value at pointer-down, or `savedValue`) so they can see how far they moved; it disappears on release. The pointer is handled by the slider itself, not by the browser, so on a phone the thumb stays under the finger and lands where the finger is lifted: a press on the thumb grabs it without a jump, a tap on the track moves the thumb there, a touch only drags once it has moved a few pixels sideways (a vertical swipe still scrolls the page), and the touch area is 44px tall. The ghost is a light ring with a dark outline, visible on the filled and the empty part of the track (`--zodal-slider-ghost-ring`, `--zodal-slider-ghost-outline`, `--zodal-slider-ghost-fill` restyle it). A readout shows the live value; the form value is written on commit (release, or each key press), not on every move.

```typescript
const settings = defineCollection(z.object({ volume: z.number().min(0).max(11) }), {
  fields: { volume: { editWidget: 'slider' } },
});
```

Bounds and step come from the form config when it carries them (`bounds: { min, max }`, `step`; `toFormConfig` does not project them yet: i2mint/zodal#43), else 0..100 by 1. `GhostSlider` is also exported on its own (`value`, `onValueChange`, `onValueCommit`, `onDragEnd`, `min`, `max`, `step`, `savedValue`, `thumbSize`); `onDragEnd(committed)` ends every pointer gesture, so a host holding a preview clears it there (a drag that came back to its start, or one the browser cancelled, commits nothing); `thumbSize` must match the thumb's rendered width (16px by default), because a range input insets its thumb by half that width at each end and the ghost is inset the same way. Single value, horizontal, either writing direction, controlled only.

`pnpm test:browser` checks the ghost's placement in headless Chromium (needs a Chromium for playwright-core, `npx playwright-core install chromium`); it is not part of `pnpm test`.

## Range slider: two thumbs, ghosts, percentile ticks

A range filter declared with `filterWidget: 'range-slider'` (or `editWidget: 'range-slider'`, when the field has no other edit widget) renders as `GhostRangeSliderField`: a two-thumb ("double cursor") slider with a pair of number fields bound to it both ways. The thumb being dragged leaves a ghost where it started; the filter value (`[min, max]`, `undefined` for an open side) is written on commit (release, a tap on the track, a key press, or blur/Enter in a field), not on every move. A thumb pushed to its end means "no bound".

```ts
fields: { year: { filterable: 'range', filterWidget: 'range-slider' } },
// pass the rows and toFilterConfig fills the range filter's `quantiles` (percentiles; a date field's in epoch ms),
// so the track is laid out by them:
const filters = toFilterConfig(collection, { data: rows });
```

The scale comes from the config: `quantiles` give a **quantile scale** (equal distances are equal shares of the data, so a skewed distribution gets room where the data is; ticks sit at the 0/10/25/50/75/90/100th percentiles, labelled with the values found there); otherwise `bounds: { min, max }` give a linear one. `quantiles` and `bounds` are typed fields of `FilterFieldConfig`. An `int` field rounds to whole numbers, a config `step` to its multiples.

Behaviour worth knowing: moving one thumb changes only its side; one pointer at a time; a press on a thumb grabs it without a jump, a press on the track moves the nearer thumb there; a touch drags only after a few pixels sideways and the track lets the page scroll vertically (a cancelled touch reverts); when the thumbs coincide, the first move's direction picks one; a key moves its thumb at least far enough to change the rounded value (arrows one percentile of the track, Page keys ten); the track is laid out left to right under any page direction. In the fields, a keystroke is never refused, a draft that is not a valid value on its side (including one past the other side) is marked `aria-invalid` and changes nothing, and blur/Enter commits only a changed value.

Use the pieces directly too: `GhostRangeSlider` (the slider), `GhostRangeSliderField` (slider + fields; `toInput`/`fromInput` convert units, e.g. dollars shown as millions), and the framework-free scales `linearScale`, `quantileScale`, `quantilesOf`. Colours come from CSS custom properties (`--zodal-range-fill`, `--zodal-range-track`, `--zodal-range-thumb`, `--zodal-range-thumb-border`, `--zodal-range-tick`); the interactive area is 44px tall; the control is a labelled `role="group"` of two `role="slider"` thumbs. `pnpm test:browser` checks, in headless Chromium, ghost placement, single commits, non-crossing, the quantile layout, grabs, coinciding thumbs, touch slop, a second finger, cancel, and right-to-left pages.

## Feedback on every press (on by default)

Every pressable these components draw (operation buttons, collection and selection operations, a `ListItem` or `GridCard` with `onOpen`) acknowledges a press on itself at once and shows that work is going on:

- `data-pressed` on `pointerdown` (CSS `:active` alone does not fire on iOS Safari);
- `data-pending`, `aria-busy` and `aria-disabled` while the callback's promise runs, with repeat presses ignored;
- a `PressIndicator` spinner once the wait passes 400 ms, kept at least 500 ms;
- `data-status` when it settles.

The look is `PRESS_CLASS` (Tailwind `data-[pressed]:` / `data-[pending]:` variants, `touch-manipulation`, `motion-reduce:` fallbacks). **Return the work's promise** from `onOperation`, `onCollectionOperation` and `onOpen` to get the pending state.

For your own components:

```tsx
import { usePress, PressIndicator, PRESS_CLASS } from '@zodal/ui-shadcn';

function LaunchTile({ app }: { app: { id: string; name: string } }) {
  const { props, state } = usePress(() => openApp(app.id), { enterKey: true });
  return (
    <article {...props} tabIndex={0} className={`${PRESS_CLASS} rounded-lg border p-4`}>
      {app.name}<PressIndicator show={state.indicator} />
    </article>
  );
}
```

**One status for every surface.** Pass `operationStatus={source}` (`createOperationStatus()`) to `CollectionView`, `ListItem` or `GridCard`, and give the same source to whatever else runs the operation (a command palette, a hotkey): `createActionFeedback(run, { shared: { source, key: operationKey('archive', itemId) } })`. The button then shows that run as pending and ignores presses until it ends. For your own components, `usePress(action, { status: { source, key } })`.

`createActionFeedback`, `FEEDBACK_MS` and `feedbackFor` are exported too. Why it is the default: i2mint/zodal `docs/adr/0001-feedback-principle.md`.

## Collection forms

Resolve each `toFormConfig` field through `formFieldAffordance` (from `@zodal/ui`), so a closed choice (an enum, a literal, a union of literals) reaches the select renderer, which writes the option's `raw` value back (numbers stay numbers) and shows the placeholder for a value that is not one of the options:

```ts
const Field = registry.resolve(formFieldAffordance(collection.fieldAffordances[config.name], config), { mode: 'form' });
```

## Validation messages

Every form renderer shows the `error` prop (`FieldRenderProps.error`): the control gets `aria-invalid` and `aria-describedby`, and the message is drawn under it. The message is not a live region: the control points at it, so it is read when the control is reached, and a form with several errors does not announce them all at once. On a failed submit, call `focusFirstInvalid(formElement)` so the first message is read. Inside a fieldset, field ids carry a prefix of that fieldset's own (`idPrefix`), so two fieldsets of one schema on a page never share an id; a host that draws the renderers itself can pass each of two forms of one schema its own `idPrefix` (`@zodal/ui-react`'s `SchemaForm` does not forward one yet: i2mint/zodal#199). In `@zodal/ui-react`'s `SchemaForm`, pass `drawErrors={false}` so it is not drawn twice.

## Field input history

A text or textarea field whose config has `history` (from the `history` affordance: `fields: { lyrics: { history: true } }`) shows a history button when the render context carries a store, `{ mode: 'form', history }`. The store is `createFieldHistory()` from `@zodal/store`, or anything of the `FieldHistoryStore` shape:

```tsx
import { createFieldHistory } from '@zodal/store';
import { createLocalStorageProvider } from '@zodal/store-localstorage';

const history = createFieldHistory({
  provider: createLocalStorageProvider({ storageKey: 'my-app.field-history' }),
});
const ctx = { mode: 'form', history };
const Field = registry.resolve(formFieldAffordance(fa, config), ctx);
<Field field={{ value, onChange }} config={config} context={ctx} />
```

- The button (lucide's `rotate-ccw-clock`, inline) is hidden while the history is empty, and named "<label> history".
- It opens a native `popover` listing past values: the first line, "+N lines" and a relative time per row, pinned first, a filter above 7 entries, a full-value preview, pin and remove per row (Shift+Delete removes the active row), and "Clear history" with Undo.
- Picking an entry records the current value first (so a pick never loses typing), replaces the value, closes the list and returns focus to the field. Alt+ArrowDown on the field opens the list.
- Controls are at least 44 px under a coarse pointer (`minTarget` to change it); on a narrow screen, or a low one (a phone held sideways), the list is a bottom sheet.
- "Clear history" clears at once; Undo stays offered for 10 seconds, even if the list is closed and reopened. A store failure (a pick, a pin, a clear) is shown in the list, and a refused pick leaves the field as it was.

For your own field renderers: `FieldHistory` attaches the button and list to any input or textarea (`history`, `config`, `label`, `value`, `onChange`, `fieldRef`), and `useFieldHistory(history, scope)`, `HistoryButton` and `HistoryList` are the pieces it is made of. Record what was used with `recordUse(fields, values, { history })` and start over with `startNewItem(...)`, both from `@zodal/ui`. The types (`FieldHistoryStore`, `HistoryEntry`) are `@zodal/ui`'s, exported again. Design: [field-input-history.md](https://github.com/i2mint/zodal/blob/main/docs/research/field-input-history.md).

## Options forms (settings, provider options)

`@zodal/ui`'s `toOptionsFormConfig(schema)` describes a settings-like object as form fields, with three widget types beyond a record form's: `'fieldset'` (a nested object, drawn as a `<fieldset>` of its fields), `'password'` (a secret: masked, never prefilled from a stored value) and `'code'` (a function, a client or a structured secret: a "Supplied in code" note, never an input). Resolve each field through `optionsFieldAffordance`:

```tsx
import { createShadcnRegistry, optionsFieldAffordance } from '@zodal/ui-shadcn';

const registry = createShadcnRegistry();

function OptionsForm({ fields, options, setOptions }) {
  return fields.map((f) => {
    const Field = registry.resolve(optionsFieldAffordance(f), { mode: 'form' })!;
    return <Field key={f.name} config={f}
      field={{ value: options[f.name], onChange: (v) => setOptions((o) => ({ ...o, [f.name]: v })) }} />;
  });
}
```

The loop runs over the top-level fields (a nested object arrives as one `'fieldset'` field, keyed by its top-level name). `optionsFieldAffordance` sends a `secret` field to `PasswordInput` and a `suppliedInCode` one to `CodeNote` whatever its `type`, so neither can land in an input that shows or edits the value.

A fieldset binds each child to the last segment of its `path` and writes the whole object back. It keeps a running value, so two child edits with no re-render in between both survive, and a new value from outside replaces it. Children resolve through the `registry` prop when given (pass your own registry so your overrides apply inside fieldsets too), else through `createShadcnRegistry()`; a `renderField` prop draws them instead, and may use hooks. A disabled fieldset disables every child.

A password input holds only what the person types, never the stored value, and clears it when the value changes from outside (a save, a reset). It shows `(unchanged)` as its placeholder while a value is stored, and writes `undefined`, never `''`, when emptied again: "no new value". Inside a fieldset that puts the stored secret back under its key; at the top level, your `onChange` decides (keep the stored secret when it receives `undefined` for a `secret` field).

The `OptionsFormField` type is `@zodal/ui`'s, exported again.

## Theme tokens

Every renderer and primitive colours itself through the shadcn/ui theme tokens, read by Tailwind utility classes (`bg-background`, `text-muted-foreground`, `border`, `rounded-md`...). Set them once, as a shadcn or tweakcn theme does, and everything here follows, except the two sliders (see below the table):

| Token | Used for |
|---|---|
| `--background`, `--foreground` | surfaces (bars, sheets, fields) and their text; the sheet's scrim is the foreground, dimmed |
| `--muted`, `--muted-foreground` | quiet surfaces (the selection banner, the active view), secondary text, the sheet's grabber |
| `--accent`, `--accent-foreground` | hover surfaces |
| `--primary`, `--primary-foreground` | the main action, links to content, checkboxes (`accent-primary`), the active view, the "Modified" badge |
| `--secondary`, `--secondary-foreground` | tag chips |
| `--destructive` | errors (a field's message, a failed history load), and what removes something (a destructive operation, Delete permanently) |
| `--popover`, `--popover-foreground` | menus and pop-ups (field history, tag suggestions) |
| `--card`, `--card-foreground` | grid cards |
| `--border`, `--input`, `--ring` | borders (shadcn's base layer makes `--border` the default), field borders, focus rings |
| `--radius` | corner radius (through `rounded-*`) |

The two sliders draw with inline styles and read their own properties, with literal fallbacks that work with no theme at all: `--zodal-slider-ghost-ring`, `-outline`, `-fill` (the ghost marker, translucent white and black) and `--zodal-range-fill`, `-track`, `-thumb`, `-thumb-border`, `-tick`. On a shadcn theme for Tailwind v4, whose tokens are whole colours, point them at the tokens once:

```css
[data-slot="range-slider"] {
  --zodal-range-fill: var(--primary);
  --zodal-range-thumb-border: var(--primary);
  --zodal-range-thumb: var(--background);
  --zodal-range-track: color-mix(in oklab, var(--muted-foreground) 30%, transparent);
  --zodal-range-tick: var(--muted-foreground);
}
```

(On the slider itself, not `:root`, so a theme set on a wrapper below the root reaches it too.)

(A Tailwind v3 theme stores tokens as bare HSL numbers; there write `hsl(var(--primary))`.)

Outside those fallbacks and black or white shadows, no palette colour (`text-blue-600`) and no literal colour appears in a class or a style: `tests/tokens.test.ts` fails on one, and checks this table names every token the classes read. `pnpm test:browser` renders the screens (collection views, selection, trash, sheets, content links and uploads, form fields with errors, tag chips and suggestions, grid cards, cells, filters, an options form) with Tailwind compiled for their classes under two token sets, in headless Chromium. It checks that every colour shown at rest (text, background, the four borders, outlines, checkboxes, the active view) changes with the set and is one of its tokens, that every token the source reads is shown somewhere, and that every class on the page compiles. The same holds with `:hover` and `:focus-visible` forced, with the field history open (and failing) or a row's menu open, and with each slider's thumb held, its own properties pointed at the tokens.

## Customization

### Override individual renderers

```typescript
import { createShadcnRegistry } from '@zodal/ui-shadcn';
import { PRIORITY } from '@zodal/ui';
import { MyFancyDatePicker } from './components';

const registry = createShadcnRegistry();

// Register a higher-priority renderer for dates
registry.register({
  tester: (field, ctx) =>
    ctx.mode === 'form' && field.zodType === 'date' ? PRIORITY.APP : -1,
  renderer: MyFancyDatePicker,
  name: 'MyFancyDatePicker',
});
```

### Use individual renderer arrays

```typescript
import { cellRenderers, formRenderers, filterRenderers } from '@zodal/ui-shadcn';

// Mix and match with your own renderers
const myRenderers = [...cellRenderers, ...myCustomRenderers];
```

## Development

```bash
npm install
npm run build       # Build with tsup
npm test            # Run tests with vitest
npm run typecheck   # TypeScript type checking
```

## Media cells

A content field whose `ContentRef` has an `audio/*` or `video/*` MIME type and a `url` is drawn as an inline player (`preload="none"`, one playing at a time); images are thumbnails, anything else a download link. For a richer player, register a cell renderer above `PRIORITY.LIBRARY`.

## License

MIT

## Collection-screen primitives

The frame around a generated table or list, usable on its own: `IconButton` (a required `label` is the `aria-label`, the tooltip and, with `showLabel`, the visible text), `OperationBar` (first few operations as icon buttons, the rest in a "more" menu; honours an operation's `placement`), `SelectionBar` (replaces the bar while items are selected) and `Sheet` (bottom sheet on narrow widths, side panel on wide; closes on scrim tap, a swipe down from its top, Escape (which closes one thing at a time: the sheet opened last, and first what is open in it, such as a suggestion list; a control of yours that uses Escape inside a sheet calls `preventDefault` on it; a Radix dialog under a sheet hears the key first and closes with it, unless you give it `onEscapeKeyDown={(e) => { if (isSheetOpen) e.preventDefault(); }}`); the page behind stays where it is, under a finger too; it takes the focus, keeps Tab inside, and gives the focus back to what opened it). Pass `icons={(name) => node}` to draw an operation's declared `icon`; without it operations are drawn as their labels. A destructive operation is never an icon alone on the bar. The "more" menu is a `RowMenu` (below): `menuProps` gives it a `container` or a `label`, and an `onRun` that fails there marks its button and is not thrown, so report the failure yourself.

They use only theme-token classes, so a shadcn / tweakcn theme applies unchanged (see [Theme tokens](#theme-tokens)).

Together they leave the screen to the collection: with a title, the bar and the saved views above it, the first item's name is within the top 30% of a 390 by 844 phone screen, as a list or a grid of items without a cover image, grouped or with a plain selection bar (`pnpm test:browser` checks it). A cover, a refusal line on the bar, or a grid both grouped and in selection takes more. Put the generated filters in the `Sheet`: inline, they push the first item below that.

### A row's "more" menu and a name typed in place

`RowMenu` is the ⋯ button of one item and its list of operations. Give it the collection's item operations (`operations={view.operations.item}`, `onRun`) or your own entries (`children={(close) => ...}` with `MenuItem` and `MenuSeparator`). What removes something (`variant: 'destructive'`) goes last, after a separator, in the destructive colour, never beside the item's primary action. The list is mounted in a portal, fixed to the viewport and in the browser's top layer (the popover API), so no scrolling list, `transform` or `backdrop-filter` ancestor clips or moves it and no overlay covers it (in a browser without that API, `zIndex` puts it above your fixed bars, default 50); that includes your own toasts, so close the menu before showing one that is to be pressed; a press outside closes it and does nothing else; scrolling never closes it (the list follows its button), Tab out of it does; closing it returns the focus to the button unless the entry moved it; its Escape is not seen by the list behind (which would clear its selection), and a field inside it keeps its own; it opens above the button when there is no room below and keeps that side while open, and a list taller than the room scrolls inside itself; one menu is open at a time; a dialog or popover around it that closes, closes it too; `container` is read when the menu opens; it works inside a modal dialog (a Radix focus trap does not pull the focus back, and in a modal native `<dialog>` or an open popover the list is mounted in it; for a trap that listens in the capture phase, pass a `container` inside it); the arrow keys, Home and End move through the entries. Its presses give feedback like every other here; while an operation returned as a promise runs, the button is pending and does not open again, and a rejection marks it `data-status="error"` (report the failure yourself).

```tsx
<RowMenu label={`More for ${song.title}`} operations={view.operations.item} onRun={(op) => run(op, song)} icons={icon} />
```

`NameInput` is a name typed in place, to create or rename: Enter or the check keeps it (trimmed), Escape or the cross drops it (`onDone(null)`; a phone has no Escape key), it answers once per draft (a repeated Enter does nothing until the name changes, or a returned promise fails), leaving the field saves nothing, an input method's Enter is not "save", and `allowEmpty` lets an emptied field mean "back to the item's own name" (`onDone('')`).

```tsx
{renaming ? <NameInput label="Song name" initial={song.title} onDone={(name) => { setRenaming(false); if (name !== null) rename(song, name); }} /> : song.title}
```
