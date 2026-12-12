export const THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS = 'gap-2.5 px-2.5 text-left';

export const THREAD_DETAILS_PANEL_LABEL_CLASS =
  '[text-box:trim-both_cap_alphabetic] overflow-x-clip overflow-y-visible';

const THREAD_DETAILS_RESTING_SURFACE_CLASS = 'bg-transparent shadow-none';
const THREAD_DETAILS_HOVER_SURFACE_CLASS =
  'hover:bg-foreground/5 data-pressed:bg-foreground/5 dark:hover:bg-foreground/10 dark:data-pressed:bg-foreground/10';
const THREAD_DETAILS_ROW_SURFACE_CLASS = `${THREAD_DETAILS_RESTING_SURFACE_CLASS} ${THREAD_DETAILS_HOVER_SURFACE_CLASS}`;
const THREAD_DETAILS_SPLIT_BUTTON_SURFACE_CLASS = `${THREAD_DETAILS_ROW_SURFACE_CLASS} data-popup-open:bg-foreground/5 dark:data-popup-open:bg-foreground/10`;
const THREAD_DETAILS_CONTROL_CLASS = `h-8 min-w-0 rounded-lg border-transparent ${THREAD_DETAILS_PANEL_ROW_CONTENT_CLASS} text-sm font-medium text-foreground/80`;

export const THREAD_DETAILS_PANEL_ROW_CLASS = `${THREAD_DETAILS_CONTROL_CLASS} w-full justify-start ${THREAD_DETAILS_ROW_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_ICON_CLASS = 'size-4 shrink-0 text-muted-foreground';

export const THREAD_DETAILS_PANEL_CHEVRON_CLASS = 'size-4 shrink-0 text-muted-foreground';

export const THREAD_DETAILS_PANEL_ICON_ACTION_CLASS = `size-6 justify-center rounded-md border-transparent bg-transparent p-0 sm:size-6 ${THREAD_DETAILS_ROW_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_META_ACTION_CLASS = `h-6 gap-1 rounded-md border-transparent px-1.5 text-xs font-medium text-muted-foreground ${THREAD_DETAILS_ROW_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_SPLIT_GROUP_CLASS = `group/details-split flex w-full items-center rounded-lg ${THREAD_DETAILS_HOVER_SURFACE_CLASS} has-[[data-popup-open]]:bg-foreground/5 dark:has-[[data-popup-open]]:bg-foreground/10`;

export const THREAD_DETAILS_PANEL_SPLIT_PRIMARY_CLASS = `${THREAD_DETAILS_CONTROL_CLASS} flex-1 justify-start rounded-e-none ${THREAD_DETAILS_SPLIT_BUTTON_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_SPLIT_SECONDARY_CLASS = `${THREAD_DETAILS_CONTROL_CLASS} h-auto min-h-8 w-8 self-stretch justify-center rounded-s-none px-0 ${THREAD_DETAILS_SPLIT_BUTTON_SURFACE_CLASS}`;

export const THREAD_DETAILS_PANEL_SPLIT_SEPARATOR_CLASS =
  'h-4 w-px shrink-0 bg-transparent group-hover/details-split:bg-border/65 group-has-[[data-popup-open]]/details-split:bg-border/65';
