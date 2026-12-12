import { memo, useEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { CommandShortcut } from '../command/command-shortcut';
import { ConversationProjectIcon } from '../conversation-sidebar/conversation-project-icon';
import { HighlightedText } from '../conversation-sidebar/conversation-sidebar-highlight';
import type { CommandPaletteItem } from './command-palette-types';

export interface CommandPaletteRowProps {
  readonly item: CommandPaletteItem;
  readonly optionId: string;
  readonly query: string;
  readonly active: boolean;
  readonly onHighlight: (id: string) => void;
  readonly onActivate: (item: CommandPaletteItem) => void;
}

export const CommandPaletteRow = memo(function CommandPaletteRow({
  item,
  optionId,
  query,
  active,
  onHighlight,
  onActivate,
}: CommandPaletteRowProps) {
  const ref = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (active && typeof ref.current?.scrollIntoView === 'function') {
      ref.current.scrollIntoView({ block: 'nearest' });
    }
  }, [active]);

  const handleMouseEnter = usePersistCallback(() => {
    onHighlight(item.id);
  });

  const handleClick = usePersistCallback(() => {
    onActivate(item);
  });

  return (
    <button
      ref={ref}
      id={optionId}
      type="button"
      role="option"
      aria-selected={active}
      data-slot="command-palette-item"
      data-active={active || undefined}
      onMouseEnter={handleMouseEnter}
      onClick={handleClick}
      className={cn(
        'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors outline-none',
        active
          ? 'bg-accent text-accent-foreground'
          : 'text-foreground/90 hover:bg-accent/70 hover:text-accent-foreground',
        item.archived && 'opacity-70',
      )}
    >
      {item.icon ? (
        <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
          {item.icon}
        </span>
      ) : item.projectIconDataUrl !== undefined ? (
        <ConversationProjectIcon iconDataUrl={item.projectIconDataUrl} className="size-4" />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 items-center gap-2">
          <HighlightedText text={item.title} query={query} className="min-w-0 flex-1 truncate" />
          {item.archived && item.archivedLabel ? (
            <span className="shrink-0 rounded-xs bg-muted px-1 py-0.5 text-2xs text-muted-foreground">
              {item.archivedLabel}
            </span>
          ) : null}
        </div>
        {item.description ? (
          <HighlightedText
            text={item.description}
            query={query}
            className="truncate text-xs text-muted-foreground"
          />
        ) : null}
      </div>
      {item.timestamp ? (
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {item.timestamp}
        </span>
      ) : null}
      {item.selected ? <Check className="size-4 shrink-0 text-primary" aria-hidden /> : null}
      {item.shortcut ? <CommandShortcut>{item.shortcut}</CommandShortcut> : null}
      {item.kind === 'submenu' ? (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      ) : null}
    </button>
  );
});
