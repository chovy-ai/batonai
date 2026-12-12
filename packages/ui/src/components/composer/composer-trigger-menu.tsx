import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { File, Folder, Sparkles, Terminal } from '../../icons';
import { cn } from '../../lib/cn';

export interface ComposerTriggerOption {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly kind: 'file' | 'directory' | 'command' | 'skill';
}

export interface ComposerTriggerMenuProps {
  readonly open: boolean;
  readonly items: readonly ComposerTriggerOption[];
  readonly activeIndex: number;
  readonly emptyLabel: string;
  readonly onSelect: (item: ComposerTriggerOption) => void;
}

export const ComposerTriggerMenu = memo(function ComposerTriggerMenu({
  open,
  items,
  activeIndex,
  emptyLabel,
  onSelect,
}: ComposerTriggerMenuProps) {
  const handleSelectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.optionId;
    const match = items.find((item) => item.id === id);
    if (match) {
      onSelect(match);
    }
  });

  if (!open) {
    return null;
  }

  return (
    <div
      data-slot="composer-trigger-menu"
      role="listbox"
      className="absolute right-0 bottom-full left-0 z-20 mb-2 max-h-60 overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg"
    >
      {items.length === 0 ? (
        <div className="px-2.5 py-2 text-xs text-muted-foreground">{emptyLabel}</div>
      ) : (
        items.map((item, index) => {
          const active = index === activeIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={active}
              data-option-id={item.id}
              onClick={handleSelectClick}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                active ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
              )}
            >
              {item.kind === 'directory' ? (
                <Folder className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              ) : item.kind === 'file' ? (
                <File className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              ) : item.kind === 'skill' ? (
                <Sparkles className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              ) : (
                <Terminal className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
              {item.description ? (
                <span className="max-w-52 truncate text-2xs text-muted-foreground">
                  {item.description}
                </span>
              ) : null}
            </button>
          );
        })
      )}
    </div>
  );
});
