import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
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
  const visibleShortcut = showCount || showDot ? undefined : shortcut;

  return (
    <li
      data-slot="icon-rail-item"
      className={cn(
        'relative min-w-0 list-none group-data-[navigation=sidebar]/shell:[&>button]:w-full group-data-[navigation=sidebar]/shell:[&>button]:justify-start group-data-[navigation=sidebar]/shell:[&>button]:gap-2.5 group-data-[navigation=sidebar]/shell:[&>button]:px-2.5 group-data-[navigation=sidebar]/shell:[&>button]:focus-visible:-outline-offset-2',
        (showCount || showDot) && 'group-data-[navigation=sidebar]/shell:[&>button]:pe-9',
        visibleShortcut && 'group-data-[navigation=sidebar]/shell:[&>button]:pe-16',
      )}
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
          size="icon"
          aria-label={label}
          aria-current={active ? 'page' : undefined}
          aria-description={describeEntry(unreadCount, attention)}
          onClick={onClick}
        >
          <span aria-hidden="true" className="contents">
            {icon}
          </span>
          <span
            aria-hidden="true"
            data-slot="icon-rail-label"
            className="hidden min-w-0 truncate group-data-[navigation=sidebar]/shell:block"
          >
            {label}
          </span>
        </Button>
      </Tooltip>
      {visibleShortcut && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute end-2 top-1/2 hidden -translate-y-1/2 group-data-[navigation=sidebar]/shell:block"
        >
          <Kbd keys={visibleShortcut} />
        </span>
      )}
      {showCount && (
        <span
          aria-hidden="true"
          data-slot="icon-rail-count"
          className="pointer-events-none absolute end-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-micro font-medium text-accent-foreground tabular-nums ring-2 ring-sidebar group-data-[navigation=sidebar]/shell:end-2 group-data-[navigation=sidebar]/shell:top-1/2 group-data-[navigation=sidebar]/shell:-translate-y-1/2"
        >
          {unreadCount > maxVisibleCount ? `${maxVisibleCount}+` : unreadCount}
        </span>
      )}
      {showDot && (
        <span className="pointer-events-none absolute end-1 top-1 flex rounded-full ring-2 ring-sidebar group-data-[navigation=sidebar]/shell:end-3 group-data-[navigation=sidebar]/shell:top-1/2 group-data-[navigation=sidebar]/shell:-translate-y-1/2">
          <AttentionDot />
        </span>
      )}
    </li>
  );
});
