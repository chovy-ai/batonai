import { type MouseEvent, memo, useLayoutEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { File, Folder, Sparkles, Terminal } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Kbd } from '../kbd/kbd';
import { Spinner } from '../spinner/spinner';
import { ComposerBannerAttachment } from './composer-banner-attachment';
import { ComposerBannerSurface } from './composer-banner-surface';

export interface ComposerTriggerOption {
  readonly id: string;
  readonly label: string;
  readonly value?: string;
  readonly description?: string;
  readonly badge?: string;
  readonly shortcut?: string;
  readonly kind: 'file' | 'directory' | 'command' | 'skill';
}

export interface ComposerTriggerMenuProps {
  readonly open: boolean;
  readonly items: readonly ComposerTriggerOption[];
  readonly activeIndex: number;
  readonly listId?: string;
  readonly loading?: boolean;
  readonly loadingLabel?: string;
  readonly emptyLabel: string;
  readonly ariaLabel?: string;
  readonly onActiveIndexChange?: (index: number) => void;
  readonly onSelect: (item: ComposerTriggerOption) => void;
}

const preventBlur = (event: MouseEvent<HTMLElement>) => {
  event.preventDefault();
};

const ICON_MAP = {
  directory: Folder,
  file: File,
  skill: Sparkles,
  command: Terminal,
} as const;

function resolveOptionClassName(active: boolean, tracksPointer: boolean): string {
  return cn(
    'flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
    active
      ? 'bg-accent text-accent-foreground'
      : tracksPointer
        ? 'text-foreground'
        : 'text-foreground hover:bg-accent/60',
  );
}

function renderOptionContent(item: ComposerTriggerOption) {
  const Icon = ICON_MAP[item.kind];
  const isSlashSkill = item.kind === 'skill' && item.label.startsWith('/');
  return (
    <>
      <Icon className="size-4 shrink-0 text-secondary-label" aria-hidden />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="min-w-0 max-w-[45%] shrink-0 truncate font-sans text-xs font-medium">
          {isSlashSkill ? (
            <>
              <span className="text-secondary-label">/</span>
              {item.label.slice(1)}
            </>
          ) : (
            item.label
          )}
        </span>
        {item.description ? (
          <span className="min-w-0 flex-1 truncate text-left text-xs text-secondary-label">
            {item.description}
          </span>
        ) : null}
        {item.shortcut ? <Kbd className="ms-auto shrink-0">{item.shortcut}</Kbd> : null}
        {item.badge ? (
          <Badge
            variant="secondary"
            size="sm"
            className={cn('shrink-0', !item.shortcut && 'ms-auto')}
          >
            {item.badge}
          </Badge>
        ) : null}
      </span>
    </>
  );
}

export const ComposerTriggerMenu = memo(function ComposerTriggerMenu({
  open,
  items,
  activeIndex,
  listId,
  loading = false,
  loadingLabel,
  emptyLabel,
  ariaLabel,
  onActiveIndexChange,
  onSelect,
}: ComposerTriggerMenuProps) {
  const listRef = useRef<HTMLDivElement | null>(null);

  const handleSelectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.optionId;
    const match = items.find((item) => item.id === id);
    if (match) {
      onSelect(match);
    }
  });

  const handleOptionMouseMove = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (!onActiveIndexChange) {
      return;
    }
    const index = Number(event.currentTarget.dataset.optionIndex);
    if (Number.isInteger(index) && index !== activeIndex) {
      onActiveIndexChange(index);
    }
  });

  useLayoutEffect(() => {
    if (!open || !listRef.current || items.length === 0 || activeIndex < 0) {
      return;
    }
    const activeEl = listRef.current.querySelector<HTMLElement>('[aria-selected="true"]');
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, items.length, open]);

  if (!open) {
    return null;
  }

  const tracksPointer = Boolean(onActiveIndexChange);

  return (
    <ComposerBannerAttachment>
      <ComposerBannerSurface
        data-slot="composer-trigger-menu"
        variant="default"
        className="flex min-h-0 w-full flex-col overflow-hidden pb-(--baton-composer-attachment-overlap)"
      >
        {loading ? (
          <div
            role="status"
            onMouseDown={preventBlur}
            className="flex items-center gap-2 px-5 py-3.5 text-xs text-secondary-label"
          >
            <Spinner size="xs" aria-hidden />
            <span>{loadingLabel ?? emptyLabel}</span>
          </div>
        ) : items.length === 0 ? (
          <div
            role="status"
            onMouseDown={preventBlur}
            className="px-5 py-3.5 text-xs text-secondary-label"
          >
            {emptyLabel}
          </div>
        ) : (
          <div
            id={listId}
            ref={listRef}
            role="listbox"
            aria-label={ariaLabel ?? 'Suggestions'}
            tabIndex={-1}
            onMouseDown={preventBlur}
            className="max-h-72 overflow-y-auto overscroll-contain p-2"
          >
            {items.map((item, index) => (
              <button
                key={item.id}
                id={listId ? `${listId}-option-${index}` : undefined}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                data-option-id={item.id}
                data-option-index={index}
                onMouseMove={handleOptionMouseMove}
                onMouseDown={preventBlur}
                onClick={handleSelectClick}
                className={resolveOptionClassName(index === activeIndex, tracksPointer)}
              >
                {renderOptionContent(item)}
              </button>
            ))}
          </div>
        )}
      </ComposerBannerSurface>
    </ComposerBannerAttachment>
  );
});
