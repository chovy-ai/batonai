import { type MouseEvent, memo, type PointerEvent, useEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { CommandShortcut } from '../command/command-shortcut';
import { ConversationProjectIcon } from '../conversation-sidebar/conversation-project-icon';
import { CommandPaletteHighlight } from './command-palette-highlight';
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
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (active && typeof ref.current?.scrollIntoView === 'function') {
      ref.current.scrollIntoView({ block: 'nearest' });
    }
  }, [active]);

  const handlePointerMove = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    const prev = lastPointerRef.current;
    if (prev && prev.x === event.clientX && prev.y === event.clientY) {
      return;
    }
    lastPointerRef.current = { x: event.clientX, y: event.clientY };
    if (!active) {
      onHighlight(item.id);
    }
  });

  const handleMouseDown = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
  });

  const handleClick = usePersistCallback(() => {
    onActivate(item);
  });

  const content = (
    <>
      {item.icon ? (
        <span
          className={cn(
            'flex size-4 shrink-0 items-center justify-center',
            active ? 'text-accent-foreground' : 'text-icon-muted',
          )}
        >
          {item.icon}
        </span>
      ) : item.projectIconDataUrl !== undefined ? (
        <ConversationProjectIcon iconDataUrl={item.projectIconDataUrl} className="size-4" />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 items-center gap-1.5">
          <CommandPaletteHighlight
            text={item.title}
            query={query}
            active={active}
            className={cn('min-w-0 truncate', item.archived && !active && 'text-muted-foreground')}
          />
          {item.subtitle ? (
            <CommandPaletteHighlight
              text={item.subtitle}
              query={query}
              active={active}
              className="max-w-44 shrink-0 truncate text-xs text-muted-foreground"
            />
          ) : null}
          {item.archived && item.archivedLabel ? (
            <span className="shrink-0 rounded-xs border border-border bg-muted px-1 py-0.5 text-2xs text-muted-foreground">
              {item.archivedLabel}
            </span>
          ) : null}
        </div>
        {item.description ? (
          <CommandPaletteHighlight
            text={item.description}
            query={query}
            active={active}
            className="truncate text-xs text-muted-foreground"
          />
        ) : null}
      </div>
      {item.timestamp ? (
        <span className="min-w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
          {item.timestamp}
        </span>
      ) : null}
      {item.selected ? <Check className="size-4 shrink-0 text-primary" aria-hidden /> : null}
      {item.shortcut ? <CommandShortcut>{item.shortcut}</CommandShortcut> : null}
      {item.kind === 'submenu' ? (
        <ChevronRight
          className="-me-0.5 ms-auto size-4 shrink-0 text-muted-foreground"
          aria-hidden
        />
      ) : null}
    </>
  );

  if (item.disabled) {
    return (
      <button
        id={optionId}
        type="button"
        disabled
        role="option"
        aria-selected={false}
        aria-disabled="true"
        data-slot="command-palette-item"
        data-disabled="true"
        className="flex min-h-8 w-full cursor-not-allowed select-none items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-foreground opacity-60 sm:min-h-7"
      >
        {content}
      </button>
    );
  }

  return (
    <button
      ref={ref}
      id={optionId}
      type="button"
      role="option"
      aria-selected={active}
      aria-checked={item.selected !== undefined ? item.selected : undefined}
      data-slot="command-palette-item"
      data-active={active || undefined}
      onPointerMove={handlePointerMove}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      className={cn(
        'flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors outline-none sm:min-h-7',
        active ? 'bg-accent text-accent-foreground' : 'text-foreground',
      )}
    >
      {content}
    </button>
  );
});
