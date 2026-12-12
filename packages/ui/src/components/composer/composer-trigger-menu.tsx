import { type MouseEvent, memo, useLayoutEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { File, Folder, Sparkles, Terminal } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import { ComposerBannerSurface } from './composer-banner-surface';

export interface ComposerTriggerOption {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly badge?: string;
  readonly kind: 'file' | 'directory' | 'command' | 'skill';
}

export interface ComposerTriggerMenuProps {
  readonly open: boolean;
  readonly items: readonly ComposerTriggerOption[];
  readonly activeIndex: number;
  readonly loading?: boolean;
  readonly loadingLabel?: string;
  readonly emptyLabel: string;
  readonly ariaLabel?: string;
  readonly onSelect: (item: ComposerTriggerOption) => void;
}

const preventBlur = (event: MouseEvent<HTMLElement>) => {
  event.preventDefault();
};

function renderOptionIcon(kind: ComposerTriggerOption['kind']) {
  if (kind === 'directory') {
    return <Folder className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
  }
  if (kind === 'file') {
    return <File className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
  }
  if (kind === 'skill') {
    return <Sparkles className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
  }
  return <Terminal className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
}

export const ComposerTriggerMenu = memo(function ComposerTriggerMenu({
  open,
  items,
  activeIndex,
  loading = false,
  loadingLabel,
  emptyLabel,
  ariaLabel,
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

  return (
    <div
      data-slot="composer-trigger-menu"
      className="mx-auto -mb-[calc(1rem+1px)] w-[calc(100%-2*var(--baton-composer-drawer-inset))]"
    >
      <ComposerBannerSurface
        variant="default"
        className="px-1.5 pt-1.5 after:block after:h-(--baton-composer-attachment-overlap)"
      >
        <div
          ref={listRef}
          role="listbox"
          aria-label={ariaLabel ?? 'Suggestions'}
          tabIndex={-1}
          onMouseDown={preventBlur}
          className="max-h-60 overflow-y-auto overscroll-contain"
        >
          {loading ? (
            <div className="flex items-center gap-2 px-2.5 py-2 text-xs text-muted-foreground">
              <Spinner size="xs" aria-hidden />
              <span>{loadingLabel ?? emptyLabel}</span>
            </div>
          ) : items.length === 0 ? (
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
                  onMouseDown={preventBlur}
                  onClick={handleSelectClick}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors',
                    active ? 'bg-accent text-accent-foreground' : 'text-foreground hover:bg-muted',
                  )}
                >
                  {renderOptionIcon(item.kind)}
                  <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                  {item.description ? (
                    <SharedTooltipTrigger label={item.description} side="top" className="max-w-xs">
                      <span className="max-w-52 truncate text-2xs text-muted-foreground">
                        {item.description}
                      </span>
                    </SharedTooltipTrigger>
                  ) : null}
                  {item.badge ? (
                    <Badge variant="outline" size="sm" className="shrink-0">
                      {item.badge}
                    </Badge>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </ComposerBannerSurface>
    </div>
  );
});
