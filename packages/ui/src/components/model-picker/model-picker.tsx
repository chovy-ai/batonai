import { memo, useMemo } from 'react';
import { AntigravityLogo, ClaudeLogo, OpenAIBlossom } from '../../icons';
import { cn } from '../../lib/cn';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { EffortGlyph } from './effort-glyph';
import {
  type EffortChoiceOption,
  resolveEffortGlyph,
  resolveServiceTierSpeed,
} from './effort-glyph-helpers';
import { FastBolt } from './fast-bolt';
import { ModelPickerEffortColumn } from './model-picker-effort-column';
import { ModelPickerFooter, type ServiceTierChoiceOption } from './model-picker-footer';
import { ModelPickerList } from './model-picker-list';
import { ModelPickerSidebar } from './model-picker-sidebar';
import {
  type FavoriteModelItem,
  type ModelChoiceOption,
  type ModelPickerLabels,
  type ModelPickerProps,
  type ModelProviderId,
  type ModelProviderOption,
  useModelPickerState,
} from './use-model-picker-state';

export type {
  FavoriteModelItem,
  ModelChoiceOption,
  ModelPickerLabels,
  ModelPickerProps,
  ModelProviderId,
  ModelProviderOption,
};

function renderProviderIcon(provider: ModelProviderId) {
  if (provider === 'claude') {
    return <ClaudeLogo size={14} aria-hidden />;
  }
  return provider === 'codex' ? (
    <OpenAIBlossom size={14} aria-hidden />
  ) : (
    <AntigravityLogo size={14} aria-hidden />
  );
}

const EMPTY_EFFORTS: readonly EffortChoiceOption[] = [];
const EMPTY_TIERS: readonly ServiceTierChoiceOption[] = [];
const EMPTY_FAVORITES: readonly FavoriteModelItem[] = [];

export const ModelPicker = memo(function ModelPicker(props: ModelPickerProps) {
  const {
    provider,
    modelId,
    providers,
    models,
    favoriteModels = EMPTY_FAVORITES,
    reasoningEffort,
    reasoningOptions = EMPTY_EFFORTS,
    serviceTier,
    serviceTierOptions = EMPTY_TIERS,
    permissionMode,
    permissionLabels,
    disabled = false,
    defaultOpen = false,
    labels,
    onSelectProvider,
    onSelectModel,
    onToggleFavorite,
    onChangeReasoningEffort,
    onChangeServiceTier,
    onChangePermissionMode,
  } = props;
  const state = useModelPickerState({
    provider,
    models,
    favoriteModels,
    reasoningOptions,
    defaultOpen,
    onSelectProvider,
    onSelectModel,
  });

  const currentModelLabel =
    models.find((item) => item.id === modelId)?.name ?? (modelId || labels.selectModel);
  const effortGlyph = useMemo(
    () => resolveEffortGlyph(reasoningOptions, reasoningEffort),
    [reasoningEffort, reasoningOptions],
  );
  const tierSpeed = resolveServiceTierSpeed(serviceTier);
  const currentTierLabel = serviceTierOptions.find((item) => item.id === serviceTier)?.label;
  const triggerTooltip = [currentModelLabel, effortGlyph?.label, currentTierLabel]
    .filter(Boolean)
    .join(' · ');
  const isFavoritesView = state.selectedTab === 'favorites' && state.query.trim().length === 0;
  const emptyListText = isFavoritesView ? (labels.noFavorites ?? labels.noModels) : labels.noModels;

  return (
    <Popover open={state.open} onOpenChange={state.handleOpenChange}>
      <SharedTooltipTrigger label={triggerTooltip} side="top">
        <PopoverTrigger
          render={
            <button
              type="button"
              disabled={disabled}
              data-slot="model-picker-trigger"
              aria-label={triggerTooltip}
              className="group/model-trigger inline-flex h-7 max-w-64 shrink cursor-pointer items-center gap-1.5 rounded-lg border border-transparent px-2 text-xs font-medium text-foreground/85 outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-accent data-popup-open:text-foreground disabled:pointer-events-none disabled:opacity-50"
            >
              <span className="shrink-0">{renderProviderIcon(provider)}</span>
              <span className="min-w-0 truncate">{currentModelLabel}</span>
              {effortGlyph || tierSpeed.fast ? (
                <span className="flex shrink-0 items-center gap-1 text-muted-foreground group-hover/model-trigger:text-foreground group-data-popup-open/model-trigger:text-foreground">
                  {effortGlyph?.special ? (
                    <span className="max-w-16 truncate text-2xs">{effortGlyph.special}</span>
                  ) : effortGlyph ? (
                    <EffortGlyph count={effortGlyph.count} filled={effortGlyph.filled} size="sm" />
                  ) : null}
                  {tierSpeed.fast ? <FastBolt ultra={tierSpeed.ultra} /> : null}
                </span>
              ) : null}
            </button>
          }
        />
      </SharedTooltipTrigger>
      <PopoverPopup
        align="start"
        side="top"
        padding="none"
        aria-label={labels.selectModel}
        initialFocus={state.searchInputRef}
        className={cn(
          'before:hidden',
          reasoningOptions.length > 0
            ? 'w-[min(34rem,calc(100vw-2rem))]'
            : 'w-[min(24rem,calc(100vw-2rem))]',
        )}
      >
        <div data-model-picker-content="true" className="flex max-h-(--available-height) flex-col">
          <div className="flex h-86.5 min-h-0">
            <ModelPickerSidebar
              selectedTab={state.selectedTab}
              providers={providers}
              showFavorites={Boolean(onToggleFavorite) || favoriteModels.length > 0}
              favoritesLabel={labels.favorites ?? 'Favorites'}
              providersAriaLabel={labels.providers ?? 'Providers'}
              onSelectTab={state.handleSelectTab}
              onFocusSearch={state.focusSearch}
            />
            <ModelPickerList
              query={state.query}
              activeProvider={provider}
              modelId={modelId}
              models={state.displayedModels}
              highlightedIndex={state.highlightedIndex}
              favoriteKeys={state.favoriteKeySet}
              favoriteStarOnHover={isFavoritesView}
              showJumpKeys={state.query.trim().length === 0}
              listLabel={labels.selectModel}
              searchPlaceholder={labels.searchPlaceholder}
              noModels={emptyListText}
              defaultBadgeLabel={labels.defaultBadge}
              addFavoriteLabel={labels.addFavorite ?? 'Add to favorites'}
              removeFavoriteLabel={labels.removeFavorite ?? 'Remove from favorites'}
              searchInputRef={state.searchInputRef}
              onSearchChange={state.handleSearchChange}
              onSearchKeyDown={state.handleSearchKeyDown}
              onHighlightChange={state.setHighlightedIndex}
              onSelectModel={state.handlePickModel}
              onToggleFavorite={onToggleFavorite}
            />
            <ModelPickerEffortColumn
              modelName={currentModelLabel}
              reasoningEffort={reasoningEffort}
              reasoningOptions={reasoningOptions}
              reasoningLabel={labels.reasoningEffort}
              defaultBadgeLabel={labels.defaultBadge}
              columnRef={state.effortColumnRef}
              onChangeReasoningEffort={onChangeReasoningEffort}
              onFocusSearch={state.focusSearch}
            />
          </div>
          <ModelPickerFooter
            serviceTier={serviceTier}
            serviceTierOptions={serviceTierOptions}
            serviceTierLabel={labels.serviceTier}
            onChangeServiceTier={onChangeServiceTier}
            permissionMode={permissionMode}
            permissionLabels={permissionLabels}
            onChangePermissionMode={onChangePermissionMode}
          />
        </div>
      </PopoverPopup>
    </Popover>
  );
});
