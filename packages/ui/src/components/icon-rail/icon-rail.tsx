import { memo, type ReactNode } from 'react';

export interface IconRailProps {
  /** `IconRailItem`s for the main entries, top to bottom. */
  children: ReactNode;
  /** `IconRailItem`s pinned to the bottom, such as settings and account. */
  footer?: ReactNode;
  /** Accessible name for the navigation landmark. Default '功能入口'. */
  label?: string;
}

/**
 * The app's left navigation. It shows labels in wide shells and icons in narrow shells.
 * Place it in `AppShell`'s `rail` slot.
 */
export const IconRail = memo(function IconRail({
  children,
  footer,
  label = '功能入口',
}: IconRailProps) {
  return (
    <nav
      aria-label={label}
      data-slot="icon-rail"
      className="flex h-full min-h-0 w-full min-w-0 flex-col gap-2 px-1.5 py-2 group-data-[navigation=sidebar]/shell:px-2"
    >
      <ul className="baton-scrollbar grid min-h-0 content-start justify-items-center gap-0.5 overflow-auto p-0.5 group-data-[navigation=sidebar]/shell:justify-items-stretch">
        {children}
      </ul>
      {footer && (
        <ul className="mt-auto grid shrink-0 justify-items-center gap-0.5 border-t border-border px-0.5 pt-2 group-data-[navigation=sidebar]/shell:justify-items-stretch">
          {footer}
        </ul>
      )}
    </nav>
  );
});
