import { memo } from 'react';
import { cn } from '../../lib/cn';

export interface ThreadMinimapProps {
  readonly entries: readonly {
    readonly id: string;
    readonly label: string;
    readonly active?: boolean;
    readonly major?: boolean;
  }[];
  readonly onSelect: (id: string) => void;
}

/** Fixed right-edge reading aid. Each tick links to a real section in the thread. */
export const ThreadMinimap = memo(function ThreadMinimap({
  entries,
  onSelect,
}: ThreadMinimapProps) {
  return (
    <nav
      aria-label="Thread sections"
      data-slot="thread-minimap"
      className="absolute right-4 top-14 z-10 flex max-h-[calc(100%_-_7rem)] w-5 flex-col items-end overflow-y-auto"
    >
      {entries.map((entry) => (
        <button
          key={entry.id}
          type="button"
          aria-label={entry.label}
          aria-current={entry.active ? 'location' : undefined}
          onClick={() => onSelect(entry.id)}
          className={cn(
            'flex h-3.5 w-5 shrink-0 items-center justify-end rounded-sm outline-none hover:bg-hover focus-visible:ring-shadow-control',
            entry.major && 'mt-3.5',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'h-0.5 rounded-full bg-muted-foreground',
              entry.major ? 'w-3' : 'w-1.5',
              entry.active ? 'opacity-65' : 'opacity-25',
            )}
          />
        </button>
      ))}
    </nav>
  );
});
