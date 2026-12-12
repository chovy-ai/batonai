import { memo } from 'react';
import { AntigravityLogo, ClaudeLogo, OpenAIBlossom } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { EffortGlyph } from './effort-glyph';
import { FastBolt } from './fast-bolt';
import { ModelPickerEffortColumn } from './model-picker-effort-column';
import { ModelPickerFooter } from './model-picker-footer';
import { ModelPickerList } from './model-picker-list';
import { ModelPickerSidebar } from './model-picker-sidebar';
import {
  DOCKED_COLLISION,
  EMPTY_FAVORITES,
  type ModelPickerProps,
  type ModelProviderId,
  useModelPickerState,
} from './use-model-picker-state';

export type {
  FavoriteModelItem,
  ModelChoiceOption,
  ModelPickerLabels,
  ModelPickerProps,
  ModelProviderId,
  ModelProviderOption,
} from './use-model-picker-state';

function renderProviderIcon(provider: ModelProviderId, iconSize: number) {
  const Icon =
    provider === 'claude' ? ClaudeLogo : provider === 'codex' ? OpenAIBlossom : AntigravityLogo;
  return <Icon size={iconSize} aria-hidden />;
}

function renderTriggerSuffix(
  trigger: ReturnType<typeof useModelPickerState>['trigger'],
  size: 'sm' | 'xs',
) {
  if (!trigger.effortWord && !trigger.effortGlyph && !trigger.tierSpeed.fast) {
    return null;
  }
  return (
    <span
      className={cn(
        'flex shrink-0 items-center gap-1.5 text-muted-foreground group-hover/model-trigger:text-foreground group-data-popup-open/model-trigger:text-foreground',
        size === 'sm' && '-ms-0.5',
      )}
    >
      {trigger.effortWord ? (
        <span className="max-w-24 truncate">{trigger.effortWord}</span>
      ) : trigger.effortGlyph ? (
        <>
          <EffortGlyph
            count={trigger.effortGlyph.count}
            filled={trigger.effortGlyph.filled}
            size={size}
          />
          <span className="sr-only">, {trigger.effortGlyph.label}</span>
        </>
      ) : null}
      {trigger.tierSpeed.fast ? (
        <>
          <FastBolt ultra={trigger.tierSpeed.ultra} />
          {trigger.currentTierLabel ? (
            <span className="sr-only">, {trigger.currentTierLabel}</span>
          ) : null}
        </>
      ) : null}
    </span>
  );
}

export const ModelPicker = memo(function ModelPicker(props: ModelPickerProps) {
  const { provider, modelId, providers, labels, onToggleFavorite, onAddProvider } = props;
  const favoriteModels = props.favoriteModels ?? EMPTY_FAVORITES;
  const size = props.size ?? 'sm';
  const state = useModelPickerState(props);
  const { trigger, showSidebar, showEffortColumn } = state;

  return (
    <Popover open={state.open} onOpenChange={state.handleOpenChange}>
      <SharedTooltipTrigger label={trigger.triggerTooltip} side="top">
        <PopoverTrigger
          render={
            <button
              type="button"
              disabled={props.disabled ?? false}
              data-slot="model-picker-trigger"
              className={cn(
                'group/model-trigger inline-flex max-w-64 shrink cursor-pointer items-center rounded-lg border border-transparent whitespace-nowrap outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-accent data-popup-open:text-foreground disabled:pointer-events-none disabled:opacity-50',
                size === 'xs'
                  ? 'h-6 gap-1 px-1.75 text-xs font-normal text-foreground/70 dark:text-muted-foreground'
                  : 'h-7 gap-1.5 px-2 text-sm font-medium text-foreground/80',
              )}
            >
              <span className="shrink-0">
                {renderProviderIcon(provider, size === 'xs' ? 14 : 16)}
              </span>
              <span className="min-w-0 max-w-56 truncate">{trigger.currentModelLabel}</span>
              {renderTriggerSuffix(trigger, size)}
              {trigger.activeModel?.isUnavailable ? (
                <Badge variant="outline" size="sm" className="shrink-0">
                  {labels.unavailableBadge ?? 'Unavailable'}
                </Badge>
              ) : null}
            </button>
          }
        />
      </SharedTooltipTrigger>
      <PopoverPopup
        align={props.popupAlign ?? 'start'}
        side="top"
        padding="none"
        touchBackdrop
        collisionAvoidance={showEffortColumn ? DOCKED_COLLISION : undefined}
        aria-label={labels.selectModel}
        initialFocus={state.searchInputRef}
        className={cn(
          'before:hidden',
          showEffortColumn
            ? 'w-[min(34.5rem,calc(100vw-2rem))]'
            : 'w-[min(22.5rem,calc(100vw-2rem))]',
        )}
      >
        <div data-model-picker-content="true" className="flex max-h-(--available-height) flex-col">
          <div className="flex h-86.5 min-h-0 max-sm:h-auto max-sm:flex-col">
            <div className="flex min-h-0 min-w-0 flex-1 flex-row overflow-hidden max-sm:h-56">
              {showSidebar ? (
                <ModelPickerSidebar
                  selectedTab={state.selectedTab}
                  providers={providers}
                  lockedProvider={props.lockedProvider ? provider : null}
                  showFavorites={Boolean(onToggleFavorite) || favoriteModels.length > 0}
                  favoritesLabel={labels.favorites ?? 'Favorites'}
                  providersAriaLabel={labels.providers ?? 'Providers'}
                  addProviderLabel={labels.addProvider}
                  providerLockedTooltip={labels.providerLockedTooltip}
                  onSelectTab={state.handleSelectTab}
                  onFocusSearch={state.focusSearch}
                  onAddProvider={onAddProvider ? state.handleAddProvider : undefined}
                />
              ) : null}
              <ModelPickerList
                query={state.query}
                activeProvider={provider}
                modelId={modelId}
                models={state.displayedModels}
                highlightedIndex={state.highlightedIndex}
                favoriteKeys={state.favoriteKeySet}
                favoriteStarOnHover={state.isFavoritesView}
                showSidebar={showSidebar}
                showJumpKeys={!state.isSearching}
                hasLegacyModels={state.hasLegacyModels}
                legacyExpanded={state.legacyExpanded}
                emptyText={state.emptyListText}
                labels={labels}
                searchInputRef={state.searchInputRef}
                onSearchChange={state.handleSearchChange}
                onSearchKeyDown={state.handleSearchKeyDown}
                onHighlightChange={state.setHighlightedIndex}
                onSelectModel={state.handlePickModel}
                onToggleFavorite={onToggleFavorite}
                onToggleLegacy={state.handleToggleLegacy}
              />
            </div>
            <ModelPickerEffortColumn
              modelName={trigger.currentModelLabel}
              reasoningEffort={props.reasoningEffort}
              reasoningOptions={props.reasoningOptions}
              reasoningLabel={labels.reasoningEffort}
              noEffortLabel={labels.noEffortLevels}
              defaultBadgeLabel={labels.defaultBadge}
              alwaysShow={showEffortColumn}
              columnRef={state.effortColumnRef}
              onChangeReasoningEffort={props.onChangeReasoningEffort}
              onFocusSearch={state.focusSearch}
            />
          </div>
          <ModelPickerFooter
            serviceTier={props.serviceTier}
            serviceTierOptions={props.serviceTierOptions}
            serviceTierLabel={labels.serviceTier}
            onChangeServiceTier={props.onChangeServiceTier}
            permissionMode={props.permissionMode}
            permissionLabels={props.permissionLabels}
            disabledPermissionModes={props.disabledPermissionModes}
            onChangePermissionMode={props.onChangePermissionMode}
          />
        </div>
      </PopoverPopup>
    </Popover>
  );
});
