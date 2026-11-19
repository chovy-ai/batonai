export const floatingMenuStyle =
  'z-60 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-menu motion-safe:animate-[baton-overlay-in_var(--baton-duration-overlay)_var(--baton-ease-overlay)]';

export const menuItemStyle =
  'relative flex min-h-7 cursor-default select-none items-center gap-2 rounded-md px-2 py-1 text-label outline-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50';

export const modalBackdropStyle =
  'fixed inset-0 z-40 bg-scrim motion-safe:animate-[baton-fade-in_var(--baton-duration-overlay)_var(--baton-ease-overlay)]';

export const modalSurfaceStyle =
  'fixed z-50 flex flex-col border border-border bg-popover text-popover-foreground shadow-floating outline-none';

export const centeredModalStyle =
  'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl motion-safe:animate-[baton-overlay-in_var(--baton-duration-overlay)_var(--baton-ease-overlay)]';

export const modalBodyStyle =
  'baton-scrollbar min-h-0 flex-1 overflow-auto overscroll-contain px-5 py-2';

export const modalFooterStyle =
  'flex shrink-0 flex-wrap justify-end gap-2 border-t border-border px-5 py-3';
