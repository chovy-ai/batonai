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
 * The app's fixed left icon rail. It never collapses; concrete content opens in tabs.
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
      className="flex h-full min-h-0 w-(--baton-rail-width) flex-col items-center gap-1 pt-1 pb-2"
    >
      <ul className="grid min-h-0 justify-items-center gap-1">{children}</ul>
      {footer && <ul className="mt-auto grid justify-items-center gap-1">{footer}</ul>}
    </nav>
  );
});
