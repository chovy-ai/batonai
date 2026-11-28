export const floatingMenuStyle =
  'z-60 rounded-xl bg-popover p-1 text-popover-foreground shadow-menu forced-colors:border forced-colors:border-control motion-safe:animate-[baton-overlay-in_var(--baton-duration-overlay)_var(--baton-ease-overlay)] motion-safe:data-[state=closed]:animate-[baton-overlay-out_var(--baton-duration-overlay-exit)_var(--baton-ease-overlay)] data-[state=closed]:pointer-events-none';

export const menuItemStyle =
  "relative flex min-h-(--baton-control-height-sm) cursor-default select-none items-center gap-(--baton-control-icon-gap) rounded-md px-(--baton-control-padding-compact) py-1 text-caption outline-none focus-visible:ring-shadow-control data-highlighted:bg-selection data-disabled:pointer-events-none data-disabled:opacity-50 max-sm:text-section [&>svg]:shrink-0 [&>svg:not([class*='size-'])]:size-3.5";

export const modalBackdropStyle =
  'fixed inset-0 z-40 bg-(--baton-modal-scrim) backdrop-blur-sm motion-safe:animate-[baton-fade-in_var(--baton-duration-overlay)_var(--baton-ease-overlay)] motion-safe:data-[state=closed]:animate-[baton-fade-out_var(--baton-duration-overlay)_var(--baton-ease-overlay)] data-[state=closed]:pointer-events-none';

export const modalSurfaceStyle =
  'fixed z-50 flex flex-col bg-popover text-popover-foreground shadow-floating outline-none motion-safe:data-[state=closed]:animate-[baton-overlay-out_var(--baton-duration-overlay-exit)_var(--baton-ease-overlay)] data-[state=closed]:pointer-events-none forced-colors:border forced-colors:border-border';

export const centeredModalStyle =
  'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-(--baton-radius-2xl) motion-safe:animate-[baton-overlay-in_var(--baton-duration-overlay)_var(--baton-ease-overlay)] motion-safe:data-[state=closed]:animate-[baton-overlay-out_var(--baton-duration-overlay-exit)_var(--baton-ease-overlay)] data-[state=closed]:pointer-events-none';

export const modalBodyStyle =
  'baton-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain px-5 py-2';

export const modalTitleStyle = 'text-heading leading-(--baton-leading-dialog-title) font-semibold';

export const modalFooterStyle =
  'flex shrink-0 flex-wrap justify-end gap-2 ring-shadow-divider-top px-5 pb-3 pt-[calc(var(--spacing)*3+1px)]';
