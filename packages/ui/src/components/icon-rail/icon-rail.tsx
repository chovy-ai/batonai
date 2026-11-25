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
 * The app's fixed narrow icon-only left navigation.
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
      className="flex h-full min-h-0 w-full min-w-0 flex-col items-center py-1.5"
    >
      <ul className="baton-scrollbar grid w-full min-h-0 content-start justify-items-center gap-1.5 overflow-auto py-0.5">
        {children}
      </ul>
      {footer && (
        <ul className="mt-auto grid w-full shrink-0 justify-items-center gap-1.5 pt-2 pb-1.5">
          {footer}
        </ul>
      )}
    </nav>
  );
});
