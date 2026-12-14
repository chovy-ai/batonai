import { memo } from 'react';
import { cn } from '../../lib/cn';
import type { SettingsNavGroup } from './settings-nav';

export interface SettingsNavGroupsProps {
  readonly groups: readonly SettingsNavGroup[];
  readonly activeId: string;
  readonly emptyLabel: string;
  readonly onSelect: (id: string) => void;
}

export const SettingsNavGroups = memo(function SettingsNavGroups({
  groups,
  activeId,
  emptyLabel,
  onSelect,
}: SettingsNavGroupsProps) {
  if (groups.length === 0) {
    return (
      <p className="px-2 py-4 text-xs text-sidebar-muted-foreground max-md:hidden">{emptyLabel}</p>
    );
  }
  return (
    <div className="flex flex-col gap-4 px-2 pb-3 pt-1">
      {groups.map((group) => (
        <div key={group.id} className="flex flex-col gap-1">
          <div
            className={cn(
              'px-2 pb-0.5 text-xs font-medium text-sidebar-muted-foreground/80 max-md:sr-only',
              group.headingHidden && 'sr-only',
            )}
          >
            {group.label}
          </div>
          {group.items.map((item) => {
            const isActive = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                data-active={isActive ? 'true' : undefined}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelect(item.id)}
                className={cn(
                  'flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-sm font-medium transition-colors max-md:justify-center max-md:px-0',
                  isActive
                    ? 'bg-sidebar-row-active text-sidebar-foreground shadow-xs'
                    : 'text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground',
                )}
              >
                <span className="flex size-4 shrink-0 items-center justify-center text-current [&>svg]:size-4">
                  {item.icon}
                </span>
                <span className="truncate max-md:sr-only">{item.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
});
