import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { History } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';

export interface TimelineNavigatorItem {
  readonly turnId: string;
  readonly index: number;
  readonly preview: string;
}

export interface TimelineNavigatorProps {
  readonly items: readonly TimelineNavigatorItem[];
  readonly activeTurnId?: string;
  readonly label: string;
  readonly emptyLabel: string;
  readonly onSelectTurn: (turnId: string) => void;
}

export const TimelineNavigator = memo(function TimelineNavigator({
  items,
  activeTurnId,
  label,
  emptyLabel,
  onSelectTurn,
}: TimelineNavigatorProps) {
  const handleSelectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const turnId = event.currentTarget.dataset.turnId;
    if (turnId) {
      onSelectTurn(turnId);
    }
  });

  if (items.length <= 1) {
    return null;
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="xs" aria-label={label}>
            <History className="size-3.5" aria-hidden />
            <span className="text-2xs tabular-nums">{items.length}</span>
          </Button>
        }
      />
      <PopoverPopup align="end" className="w-72 p-1.5">
        <div className="px-2 py-1 text-2xs font-medium text-muted-foreground">{label}</div>
        <div
          role="listbox"
          aria-label={label}
          className="flex max-h-64 flex-col gap-0.5 overflow-y-auto"
        >
          {items.length === 0 ? (
            <div className="px-2 py-3 text-center text-xs text-muted-foreground">{emptyLabel}</div>
          ) : (
            items.map((item) => (
              <button
                key={item.turnId}
                type="button"
                role="option"
                aria-selected={activeTurnId === item.turnId}
                data-turn-id={item.turnId}
                onClick={handleSelectClick}
                className={cn(
                  'flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors',
                  activeTurnId === item.turnId
                    ? 'bg-accent text-accent-foreground'
                    : 'text-foreground hover:bg-muted',
                )}
              >
                <span className="shrink-0 font-mono text-2xs text-muted-foreground">
                  {`#${item.index + 1}`}
                </span>
                <span className="truncate">{item.preview || `#${item.index + 1}`}</span>
              </button>
            ))
          )}
        </div>
      </PopoverPopup>
    </Popover>
  );
});
