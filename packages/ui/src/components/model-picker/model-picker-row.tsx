import { type MouseEvent, memo } from 'react';
import { AntigravityLogo, Check, ClaudeLogo, OpenAIBlossom, Star } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Kbd } from '../kbd/kbd';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { ModelChoiceOption, ModelProviderId } from './use-model-picker-state';

export interface ModelPickerRowProps {
  readonly item: ModelChoiceOption;
  readonly index: number;
  readonly itemProvider: ModelProviderId;
  readonly selected: boolean;
  readonly highlighted: boolean;
  readonly isFavorite: boolean;
  readonly favoriteStarOnHover: boolean;
  readonly jumpLabel: string | null;
  readonly newBadgeLabel: string;
  readonly unavailableBadgeLabel: string;
  readonly addFavoriteLabel: string;
  readonly removeFavoriteLabel: string;
  readonly showFavoriteButton: boolean;
  readonly onHover: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleFavoriteClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

function renderRowProviderIcon(provider: ModelProviderId) {
  if (provider === 'claude') {
    return <ClaudeLogo size={16} aria-hidden />;
  }
  if (provider === 'codex') {
    return <OpenAIBlossom size={16} aria-hidden />;
  }
  return <AntigravityLogo size={16} aria-hidden />;
}

export const ModelPickerRow = memo(function ModelPickerRow({
  item,
  index,
  itemProvider,
  selected,
  highlighted,
  isFavorite,
  favoriteStarOnHover,
  jumpLabel,
  newBadgeLabel,
  unavailableBadgeLabel,
  addFavoriteLabel,
  removeFavoriteLabel,
  showFavoriteButton,
  onHover,
  onClick,
  onToggleFavoriteClick,
}: ModelPickerRowProps) {
  const isDisabled = Boolean(item.disabledReason);
  const rowTooltip = item.disabledReason ?? item.description;

  const selectButton = (
    <button
      type="button"
      disabled={isDisabled}
      aria-pressed={selected}
      data-model-id={item.id}
      data-provider={itemProvider}
      data-index={index}
      onMouseEnter={onHover}
      onClick={onClick}
      className={cn(
        'flex h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 py-1 pr-1 pl-2 text-left text-sm outline-none',
        isDisabled && 'cursor-not-allowed',
      )}
    >
      <span className="shrink-0 text-muted-foreground">{renderRowProviderIcon(itemProvider)}</span>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="min-w-0 truncate text-sm font-normal leading-snug text-foreground">
          {item.name}
        </span>
        {selected ? <Check className="size-3.5 shrink-0 text-foreground" aria-hidden /> : null}
        {item.subProvider ? (
          <span className="min-w-0 shrink truncate text-xs text-muted-foreground dark:text-muted-foreground/85">
            {item.subProvider}
          </span>
        ) : null}
        {item.badge === 'new' ? (
          <span className="shrink-0 rounded-xs border border-update/35 bg-update/10 dark:bg-update/15 px-1 py-0.5 text-3xs font-bold uppercase leading-none tracking-wide text-update-foreground">
            {newBadgeLabel}
          </span>
        ) : null}
        {item.isUnavailable ? (
          <Badge variant="outline" size="sm" className="shrink-0">
            {unavailableBadgeLabel}
          </Badge>
        ) : null}
      </div>
    </button>
  );

  return (
    <li
      data-highlighted={highlighted || undefined}
      className={cn(
        'group relative flex w-full items-center gap-1 rounded-sm transition-colors',
        isDisabled && 'opacity-64',
        highlighted ? 'bg-foreground/[0.09] text-accent-foreground' : 'hover:bg-foreground/[0.09]',
      )}
    >
      {rowTooltip ? (
        <SharedTooltipTrigger label={rowTooltip} side="left" className="max-w-56">
          {selectButton}
        </SharedTooltipTrigger>
      ) : (
        selectButton
      )}

      <div className="flex shrink-0 items-center gap-1.5 pr-1.5">
        {showFavoriteButton ? (
          <SharedTooltipTrigger
            label={isFavorite ? removeFavoriteLabel : addFavoriteLabel}
            side="top"
          >
            <button
              type="button"
              disabled={isDisabled}
              data-model-id={item.id}
              data-provider={itemProvider}
              aria-label={isFavorite ? removeFavoriteLabel : addFavoriteLabel}
              onClick={onToggleFavoriteClick}
              className={cn(
                'flex size-5 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-opacity hover:bg-foreground/10 hover:text-foreground disabled:pointer-events-none',
                isFavorite && 'text-warning',
                (!isFavorite || favoriteStarOnHover) &&
                  'opacity-0 group-hover:opacity-100 group-data-highlighted:opacity-100 focus-visible:opacity-100',
              )}
            >
              <Star
                className={cn('size-3.5 sm:size-3', isFavorite && 'fill-current')}
                aria-hidden
              />
            </button>
          </SharedTooltipTrigger>
        ) : null}
        {jumpLabel ? <Kbd>{jumpLabel}</Kbd> : null}
      </div>
    </li>
  );
});
