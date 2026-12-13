import {
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  type RefObject,
  useLayoutEffect,
  useRef,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Search } from '../../icons';
import { cn } from '../../lib/cn';
import { ModelPickerRow } from './model-picker-row';
import type {
  ModelChoiceOption,
  ModelPickerLabels,
  ModelProviderId,
} from './use-model-picker-state';

export interface ModelPickerListProps {
  readonly query: string;
  readonly activeProvider: ModelProviderId;
  readonly modelId: string;
  readonly models: readonly ModelChoiceOption[];
  readonly highlightedIndex: number;
  readonly favoriteKeys: ReadonlySet<string>;
  readonly favoriteStarOnHover?: boolean;
  readonly showSidebar?: boolean;
  readonly showJumpKeys?: boolean;
  readonly hasLegacyModels?: boolean;
  readonly legacyExpanded?: boolean;
  readonly emptyText: string;
  readonly labels: ModelPickerLabels;
  readonly searchInputRef: RefObject<HTMLInputElement | null>;
  readonly onSearchChange: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onSearchKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly onHighlightChange: (index: number) => void;
  readonly onSelectModel: (modelId: string, provider?: ModelProviderId) => void;
  readonly onToggleFavorite?: (provider: ModelProviderId, modelId: string) => void;
  readonly onToggleLegacy?: () => void;
}

export const ModelPickerList = memo(function ModelPickerList({
  query,
  activeProvider,
  modelId,
  models,
  highlightedIndex,
  favoriteKeys,
  favoriteStarOnHover = false,
  showSidebar = true,
  showJumpKeys = false,
  hasLegacyModels = false,
  legacyExpanded = false,
  emptyText,
  labels,
  searchInputRef,
  onSearchChange,
  onSearchKeyDown,
  onHighlightChange,
  onSelectModel,
  onToggleFavorite,
  onToggleLegacy,
}: ModelPickerListProps) {
  const listRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (models.length === 0 || highlightedIndex < 0) {
      return;
    }
    const active = listRef.current?.querySelector<HTMLElement>('[data-highlighted="true"]');
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex, models.length]);

  const handleModelClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.modelId;
    const itemProvider = event.currentTarget.dataset.provider as ModelProviderId | undefined;
    if (id) {
      onSelectModel(id, itemProvider);
    }
  });

  const handleModelHover = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const idx = Number(event.currentTarget.dataset.index);
    if (Number.isFinite(idx)) {
      onHighlightChange(idx);
    }
  });

  const handleFavoriteClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const id = event.currentTarget.dataset.modelId;
    const itemProvider =
      (event.currentTarget.dataset.provider as ModelProviderId | undefined) ?? activeProvider;
    if (id && onToggleFavorite) {
      onToggleFavorite(itemProvider, id);
    }
  });

  return (
    <div
      className={cn(
        'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-muted/40',
        showSidebar && 'border-l border-border/70',
      )}
    >
      <div className="block min-w-0 shrink-0 px-3 pt-2.5">
        <div className="relative flex h-8.25 -translate-y-px items-center border-b border-border/70 pb-1.5 transition-colors focus-within:border-ring">
          <Search
            aria-hidden="true"
            className="pointer-events-none mr-1.5 size-4 shrink-0 text-muted-foreground/55"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={onSearchChange}
            onKeyDown={onSearchKeyDown}
            placeholder={labels.searchPlaceholder}
            aria-label={labels.searchPlaceholder}
            className="h-6.5 w-full bg-transparent font-sans text-sm leading-6.5 text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
        </div>
      </div>

      <div
        ref={listRef}
        className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain px-2 py-1.5"
      >
        {models.length === 0 && !hasLegacyModels ? (
          <div className="px-2 py-8 text-center text-sm text-muted-foreground">{emptyText}</div>
        ) : (
          <ul aria-label={labels.selectModel} className="m-0 flex list-none flex-col gap-0.5 p-0">
            {models.map((item, index) => {
              const itemProvider = item.provider ?? activeProvider;
              const favKey = `${itemProvider}:${item.id}`;
              return (
                <ModelPickerRow
                  key={favKey}
                  item={item}
                  index={index}
                  itemProvider={itemProvider}
                  selected={item.id === modelId && itemProvider === activeProvider}
                  highlighted={index === highlightedIndex}
                  isFavorite={favoriteKeys.has(favKey)}
                  favoriteStarOnHover={favoriteStarOnHover}
                  jumpLabel={showJumpKeys && index < 9 ? String(index + 1) : null}
                  newBadgeLabel={labels.newBadge ?? 'New'}
                  unavailableBadgeLabel={labels.unavailableBadge ?? 'Unavailable'}
                  addFavoriteLabel={labels.addFavorite ?? 'Add to favorites'}
                  removeFavoriteLabel={labels.removeFavorite ?? 'Remove from favorites'}
                  showFavoriteButton={Boolean(onToggleFavorite)}
                  onHover={handleModelHover}
                  onClick={handleModelClick}
                  onToggleFavoriteClick={handleFavoriteClick}
                />
              );
            })}
            {hasLegacyModels && onToggleLegacy ? (
              <li>
                <button
                  type="button"
                  aria-expanded={legacyExpanded}
                  onClick={onToggleLegacy}
                  className="flex h-8 w-full cursor-pointer items-center rounded-sm px-2 py-1 text-left text-sm leading-snug text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.09] hover:text-foreground focus-visible:bg-foreground/[0.09] focus-visible:text-foreground"
                >
                  {legacyExpanded
                    ? (labels.showLess ?? 'Show less')
                    : (labels.showMore ?? 'Show more')}
                </button>
              </li>
            ) : null}
          </ul>
        )}
      </div>
    </div>
  );
});
