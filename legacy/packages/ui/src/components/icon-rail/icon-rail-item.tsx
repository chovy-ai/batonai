import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { BatonIconContext } from '../../icons/baton-icon';
import { cn } from '../../lib/cn';
import type { ShortcutKey } from '../../lib/shortcut';
import { AttentionDot } from '../attention-dot/attention-dot';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { Tooltip } from '../tooltip/tooltip';

const maxVisibleCount = 99;
const activeIconContext = { size: 24, weight: 'duotone' } as const;
const inactiveIconContext = { size: 24, weight: 'regular' } as const;

export interface IconRailItemProps {
  /** Entry name, used as the accessible name and the tooltip text. */
  label: string;
  icon: ReactNode;
  /** The current route belongs to this entry. */
  active?: boolean;
  /** Shortcut shown in the tooltip; the app owns the key binding itself. */
  shortcut?: readonly ShortcutKey[];
  /** Unread count shown as a corner badge; hidden when 0 or undefined. */
  unreadCount?: number;
  /** Something under this entry is waiting for the user. Hidden while a count is shown. */
  attention?: boolean;
  onClick?: () => void;
}

function describeEntry(unreadCount: number, attention: boolean): string | undefined {
  if (unreadCount > 0) {
    return uiMessages.t('iconRailUnread', { count: unreadCount });
  }
  return attention ? uiMessages.t('iconRailAttention') : undefined;
}

/** One fixed entry in the app's left icon rail. Must be rendered inside `IconRail`. */
export const IconRailItem = memo(function IconRailItem({
  label,
  icon,
  active = false,
  shortcut,
  unreadCount = 0,
  attention = false,
  onClick,
}: IconRailItemProps) {
  useTranslator(uiMessages);
  const showCount = unreadCount > 0;
  const showDot = attention && !showCount;

  return (
    <li
      data-slot="icon-rail-item"
      data-active={active || undefined}
      className="relative flex w-full min-w-0 list-none justify-center [&_[data-slot=button]>span>span>svg]:size-(--baton-rail-item-icon-size)"
    >
      <Tooltip
        side="right"
        content={
          <span className="flex items-center gap-2">
            {label}
            {shortcut && <Kbd keys={shortcut} />}
          </span>
        }
      >
        <Button
          variant={active ? 'selected' : 'ghost'}
          size="icon-lg"
          aria-label={label}
          aria-current={active ? 'page' : undefined}
          aria-description={describeEntry(unreadCount, attention)}
          onClick={onClick}
        >
          <span
            aria-hidden="true"
            className="grid place-items-center [&>span>svg]:size-(--baton-rail-item-icon-size)"
          >
            <BatonIconContext.Provider value={inactiveIconContext}>
              <span
                className={cn(
                  'col-start-1 row-start-1 text-muted-foreground motion-safe:transition-opacity',
                  active && 'opacity-0',
                )}
              >
                {icon}
              </span>
            </BatonIconContext.Provider>
            <BatonIconContext.Provider value={activeIconContext}>
              <span
                className={cn(
                  'col-start-1 row-start-1 text-foreground motion-safe:transition-opacity',
                  !active && 'opacity-0',
                )}
              >
                {icon}
              </span>
            </BatonIconContext.Provider>
          </span>
        </Button>
      </Tooltip>
      {showCount && (
        <span
          aria-hidden="true"
          data-slot="icon-rail-count"
          className="pointer-events-none absolute end-1 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-micro leading-none font-medium text-accent-foreground tabular-nums ring-2 ring-shell"
        >
          {unreadCount > maxVisibleCount ? `${maxVisibleCount}+` : unreadCount}
        </span>
      )}
      {showDot && (
        <span className="pointer-events-none absolute end-1.5 top-1 flex rounded-full ring-2 ring-shell">
          <AttentionDot />
        </span>
      )}
    </li>
  );
});
