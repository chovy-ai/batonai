export type FieldAppearance = 'default' | 'plain';

export const plainFieldStyle =
  'w-full min-w-0 rounded-md border-0 bg-transparent text-body text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50';

export type FieldSize = 'sm' | 'default' | 'lg';

/** Shared height tiers for single-line inputs, selects, and pickers. */
export const fieldSizeStyle: Record<FieldSize, string> = {
  sm: 'h-(--baton-control-height-sm)',
  default: 'h-(--baton-control-height-md)',
  lg: 'h-(--baton-control-height-lg) rounded-lg',
};

/** Shared look of single-line and multi-line text fields. */
export const fieldStyle =
  'w-full min-w-0 rounded-md border border-control bg-input px-(--baton-control-padding-standard) text-body font-normal text-foreground motion-safe:transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-invalid:border-danger aria-invalid:focus-visible:outline-danger disabled:bg-muted disabled:text-muted-foreground max-sm:text-section';

/** Shared look of button-backed picker triggers (Combobox, DatePicker, TimePicker). */
export const pickerTriggerStyle = `${fieldStyle} inline-flex items-center justify-between gap-(--baton-control-icon-gap) text-left whitespace-nowrap motion-safe:transition-colors hover:bg-muted aria-expanded:bg-selection disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground`;
