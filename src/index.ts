/**
 * @zodal/ui-shadcn: zodal renderers as React components (shadcn/Tailwind styling).
 *
 * `createShadcnRegistry()` holds every renderer; the arrays (`cellRenderers`,
 * `formRenderers`, `filterRenderers`, content renderers) are exported for
 * selective use, and the tag widgets' factories for custom settings.
 */

export { createShadcnRegistry } from './registry.js';
export type { ShadcnRegistryOptions } from './registry.js';
export { cellRenderers } from './renderers/cell-renderers.js';
export { formRenderers } from './renderers/form-renderers.js';
export { focusFirstInvalid, fieldId } from './field-error.js';
export { cellLabel } from './renderers/cell-renderers.js';
export { filterRenderers } from './renderers/filter-renderers.js';
export { optionsFormRenderers } from './renderers/options-form-renderers.js';
export type { OptionsFieldProps } from './renderers/options-form-renderers.js';
/** @deprecated Import from `@zodal/ui` (moved there in 0.2.7); re-exported so existing imports keep working. */
export { formFieldAffordance } from '@zodal/ui';
export { optionsFieldAffordance } from './options-form-types.js';
export type { OptionsFormField } from './options-form-types.js';
export { contentCellRenderers, contentFormRenderers } from './renderers/content-renderers.js';
export {
  useFieldHistory,
  HistoryButton,
  HistoryList,
  HistoryIcon,
  FieldHistory,
  historyLine,
  relativeTime,
  HISTORY_FILTER_THRESHOLD,
  HISTORY_UNDO_MS,
  HISTORY_TOUCH_TARGET_PX,
} from './components/field-history.js';
export type { FieldHistoryState, HistoryButtonProps, HistoryListProps, FieldHistoryProps } from './components/field-history.js';
export { fieldHistoryOf, DEFAULT_HISTORY_MAX } from './history-types.js';
export type { FieldHistoryStore, HistoryEntry, HistoryReason, ResolvedFieldHistory } from './history-types.js';
export { CollectionView, ListItem, GridCard, itemId, loadFeedbackOf } from './renderers/view-renderers.js';
export type { ItemViewProps, CollectionViewProps, ValueRenderer, ViewLoadStatus, ReorderOptions, ItemReorder } from './renderers/view-renderers.js';
export { groupItems, groupId } from '@zodal/ui';
// The list-or-grid ViewConfig these components draw; @zodal/ui's own ViewConfig also has a kanban kind.
export type { ViewConfig } from './renderers/view-renderers.js';
export type { ItemGroup, GroupItemsOptions, ViewFieldConfig, ViewGroupConfig, ViewOperationConfig } from '@zodal/ui';
export { GhostSlider, thumbLeft, thumbGripStyle, valuePercent, snapToStep, DEFAULT_THUMB_SIZE_PX, SLIDER_TOUCH_TARGET_PX, SLIDER_TOUCH_SLOP_PX } from './components/ghost-slider.js';
export type { GhostSliderProps } from './components/ghost-slider.js';
export { sliderRange, SLIDER_DEFAULTS, hasLineBreak, GROWN_TEXT_MAX_ROWS } from './renderers/form-renderers.js';
export {
  GhostRangeSlider,
  GhostRangeSliderField,
  rangePositions,
  rangeValueAt,
  labelledTicks,
  DEFAULT_RANGE_THUMB_PX,
  TOUCH_TARGET_PX,
  KEY_STEP,
  PAGE_STEP,
} from './components/ghost-range-slider.js';
export type { GhostRangeSliderProps, GhostRangeSliderFieldProps, RangeValue } from './components/ghost-range-slider.js';
export { linearScale, quantileScale, quantilesOf, DEFAULT_TICK_PERCENTILES } from './components/slider-scale.js';
export type { SliderScale, SliderTick } from './components/slider-scale.js';
export { rangeSliderScale } from './renderers/filter-renderers.js';
export { usePress, PressIndicator, PRESS_CLASS } from './press.js';
export type { PressOptions, PressProps } from './press.js';
export { FEEDBACK_MS, feedbackFor, createActionFeedback, isCommandFailure, createOperationStatus, operationKey } from './action-feedback.js';
export type { FeedbackLevel, ActionStatus, ActionFeedbackState, ActionFeedbackOptions, ActionFeedback, FeedbackClock, OperationStatusSource } from './action-feedback.js';
export { ViewSwitcher, pickPresentation, CHIPS_MAX, MENU_MAX } from './renderers/view-switcher.js';
export type { ViewSwitcherProps, SwitcherView, ViewPresentation } from './renderers/view-switcher.js';
export {
  SelectAllCheckbox, RowCheckbox, SelectionBanner, ActionBar, useLongPress,
  shiftRangeIds, headerCheckState, selectionBannerText, refusalText, LONG_PRESS_MS,
} from './renderers/selection-renderers.js';
export type { SelectAllCheckboxProps, RowCheckboxProps, SelectionBannerProps, ActionBarProps, BulkAction } from './renderers/selection-renderers.js';
export { TrashView, daysLeft } from './renderers/trash-view.js';
export type { TrashViewProps } from './renderers/trash-view.js';
export {
  IconButton, OperationBar, SelectionBar, Sheet, splitOperations, SWIPE_CLOSE_PX, BAR_MAX, NARROW_MAX_PX,
} from './renderers/collection-primitives.js';
export type { IconButtonProps, BarMenuProps, BarOperation, OperationBarProps, SelectionBarProps, SheetProps } from './renderers/collection-primitives.js';
export { RowMenu, MenuItem, MenuSeparator, NameInput, groupMenuOperations, MENU_EDGE_PX, MENU_Z_INDEX } from './renderers/row-menu.js';
export type { RowMenuProps, RowMenuOperation, MenuItemProps, NameInputProps } from './renderers/row-menu.js';
export {
  createTagInput,
  createChipFilter,
  createChipCell,
  TagInput,
  ChipFilter,
  ChipFilterAll,
  toContainsAllFilter,
  fromContainsAllFilter,
  DEFAULT_ALL_OF_CAPTION,
  ChipCell,
} from './renderers/tag-renderers.js';
export {
  DEFAULT_TAG_MESSAGES,
  DEFAULT_TAG_SETTINGS,
  resolveTagSettings,
  toContainsFilter,
  fromContainsFilter,
  createSuggestionController,
} from '@zodal/ui';
export type {
  TagMessages,
  TagSettings,
  TagValue,
  TagOption,
  SuggestionState,
  SuggestionController,
} from '@zodal/ui';
export type {
  CellProps,
  FormFieldProps,
  FilterFieldProps,
  FieldBinding,
  BoundFieldProps,
  FieldRenderContext,
} from './types.js';
