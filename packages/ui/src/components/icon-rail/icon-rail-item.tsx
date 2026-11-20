import { memo, type ReactNode } from 'react';
import type { ShortcutKey } from '../../lib/shortcut';
import { AttentionDot } from '../attention-dot/attention-dot';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { Tooltip } from '../tooltip/tooltip';

const maxVisibleCount = 99;

export interface IconRailItemProps {
  /** Entry name, used as the accessible name and the tooltip text. */
  label: string;
  icon: ReactNode;
  /** The current tab belongs to this entry. */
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
    return `${unreadCount} 条未读`;
  }
  return attention ? '有等待你处理的条目' : undefined;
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
  const showCount = unreadCount > 0;
  const showDot = attention && !showCount;

  return (
    <li data-slot="icon-rail-item" className="relative list-none">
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
          <span aria-hidden="true" className="contents">
            {icon}
          </span>
        </Button>
      </Tooltip>
      {showCount && (
        <span
          aria-hidden="true"
          data-slot="icon-rail-count"
          className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-micro font-medium text-primary-foreground tabular-nums ring-2 ring-background"
        >
          {unreadCount > maxVisibleCount ? `${maxVisibleCount}+` : unreadCount}
        </span>
      )}
      {showDot && (
        <span className="pointer-events-none absolute top-1.5 right-1.5 flex rounded-full ring-2 ring-background">
          <AttentionDot />
        </span>
      )}
    </li>
  );
});
