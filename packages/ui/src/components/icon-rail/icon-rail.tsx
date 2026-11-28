import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { IconRailIndicator } from './icon-rail-indicator';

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
export const IconRail = memo(function IconRail({ children, footer, label }: IconRailProps) {
  const t = useTranslator(uiMessages);

  return (
    <nav
      aria-label={label ?? t('iconRailLabel')}
      data-slot="icon-rail"
      className="relative flex h-full min-h-0 w-full min-w-0 flex-col items-center pt-2.5 pb-0.75"
    >
      <IconRailIndicator />
      <ul className="baton-scrollbar grid w-full min-h-0 content-start justify-items-center gap-2 overflow-auto">
        {children}
      </ul>
      {footer && (
        <ul className="mt-auto grid w-full shrink-0 justify-items-center gap-1 pt-2 [&_[data-slot=icon-rail-item]_[data-slot=button]>span>span>svg]:size-4.5">
          {footer}
        </ul>
      )}
    </nav>
  );
});
