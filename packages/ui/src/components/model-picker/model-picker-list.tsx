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
import { ModelPickerRow } from './model-picker-row';
import type { ModelChoiceOption, ModelProviderId } from './use-model-picker-state';

export interface ModelPickerListProps {
  readonly query: string;
  readonly activeProvider: ModelProviderId;
  readonly modelId: string;
  readonly models: readonly ModelChoiceOption[];
  readonly highlightedIndex: number;
  readonly favoriteKeys: ReadonlySet<string>;
  readonly favoriteStarOnHover?: boolean;
  readonly showJumpKeys?: boolean;
  readonly listLabel?: string;
  readonly searchPlaceholder: string;
  readonly noModels: string;
  readonly defaultBadgeLabel?: string;
  readonly addFavoriteLabel: string;
  readonly removeFavoriteLabel: string;
  readonly searchInputRef: RefObject<HTMLInputElement | null>;
  readonly onSearchChange: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onSearchKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly onHighlightChange: (index: number) => void;
  readonly onSelectModel: (modelId: string, provider?: ModelProviderId) => void;
  readonly onToggleFavorite?: (provider: ModelProviderId, modelId: string) => void;
}

export const ModelPickerList = memo(function ModelPickerList({
  query,
  activeProvider,
  modelId,
  models,
  highlightedIndex,
  favoriteKeys,
  favoriteStarOnHover = false,
  showJumpKeys = false,
  listLabel = 'Models',
  searchPlaceholder,
  noModels,
  defaultBadgeLabel = 'Default',
  addFavoriteLabel,
  removeFavoriteLabel,
  searchInputRef,
  onSearchChange,
  onSearchKeyDown,
  onHighlightChange,
  onSelectModel,
  onToggleFavorite,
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
    <div className="flex min-h-0 min-w-0 flex-1 flex-col border-l border-border/70 bg-muted/40">
      <div className="relative flex h-9 shrink-0 items-center border-b border-border/70 px-2.5">
        <Search className="mr-2 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          onChange={onSearchChange}
          onKeyDown={onSearchKeyDown}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="h-full w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
      </div>

      <div
        ref={listRef}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-1.5"
      >
        {models.length === 0 ? (
          <div className="px-2 py-8 text-center text-xs text-muted-foreground">{noModels}</div>
        ) : (
          <ul aria-label={listLabel} className="m-0 flex list-none flex-col gap-0.5 p-0">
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
                  defaultBadgeLabel={defaultBadgeLabel}
                  addFavoriteLabel={addFavoriteLabel}
                  removeFavoriteLabel={removeFavoriteLabel}
                  showFavoriteButton={Boolean(onToggleFavorite)}
                  onHover={handleModelHover}
                  onClick={handleModelClick}
                  onToggleFavoriteClick={handleFavoriteClick}
                />
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
});
