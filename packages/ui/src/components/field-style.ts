/** Shared look of single-line and multi-line text fields. */
export const fieldStyle =
  'w-full min-w-0 rounded-lg border border-border bg-card px-[var(--baton-control-padding-standard)] text-[length:var(--baton-type-label)] font-normal text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring aria-invalid:border-danger disabled:bg-muted disabled:text-muted-foreground';

/** Shared look of button-backed picker triggers (Combobox, DatePicker, TimePicker). */
export const pickerTriggerStyle = `${fieldStyle} inline-flex h-[var(--baton-control-height-md)] items-center justify-between gap-[var(--baton-control-icon-gap)] text-left whitespace-nowrap motion-safe:transition-colors hover:bg-muted disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground`;
