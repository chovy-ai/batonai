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
  readonly defaultBadgeLabel: string;
  readonly addFavoriteLabel: string;
  readonly removeFavoriteLabel: string;
  readonly showFavoriteButton: boolean;
  readonly onHover: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleFavoriteClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

function renderRowProviderIcon(provider: ModelProviderId) {
  if (provider === 'claude') {
    return <ClaudeLogo size={14} aria-hidden />;
  }
  if (provider === 'codex') {
    return <OpenAIBlossom size={14} aria-hidden />;
  }
  return <AntigravityLogo size={14} aria-hidden />;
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
  defaultBadgeLabel,
  addFavoriteLabel,
  removeFavoriteLabel,
  showFavoriteButton,
  onHover,
  onClick,
  onToggleFavoriteClick,
}: ModelPickerRowProps) {
  return (
    <div
      data-highlighted={highlighted || undefined}
      className={cn(
        'group relative flex w-full items-center gap-1 rounded-lg transition-colors',
        highlighted ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
      )}
    >
      <button
        type="button"
        role="option"
        aria-selected={selected}
        data-model-id={item.id}
        data-provider={itemProvider}
        data-index={index}
        onMouseEnter={onHover}
        onClick={onClick}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 pr-1 pl-2 text-left text-xs outline-none"
      >
        <span className="shrink-0">{renderRowProviderIcon(itemProvider)}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-medium text-foreground">{item.name}</span>
            {selected ? <Check className="size-3.5 shrink-0 text-foreground" aria-hidden /> : null}
            {item.isDefault && !selected ? (
              <Badge variant="outline" size="sm" className="shrink-0">
                {defaultBadgeLabel}
              </Badge>
            ) : null}
          </div>
          {item.description ? (
            <div className="truncate text-2xs text-muted-foreground">{item.description}</div>
          ) : null}
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1 pr-1.5">
        {showFavoriteButton ? (
          <SharedTooltipTrigger
            label={isFavorite ? removeFavoriteLabel : addFavoriteLabel}
            side="top"
          >
            <button
              type="button"
              data-model-id={item.id}
              data-provider={itemProvider}
              aria-label={isFavorite ? removeFavoriteLabel : addFavoriteLabel}
              onClick={onToggleFavoriteClick}
              className={cn(
                'flex size-5 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-opacity hover:bg-foreground/10 hover:text-foreground',
                isFavorite && 'text-warning',
                (!isFavorite || favoriteStarOnHover) &&
                  'opacity-0 group-hover:opacity-100 group-data-highlighted:opacity-100 focus-visible:opacity-100',
              )}
            >
              <Star className={cn('size-3', isFavorite && 'fill-current')} aria-hidden />
            </button>
          </SharedTooltipTrigger>
        ) : null}
        {jumpLabel ? <Kbd>{jumpLabel}</Kbd> : null}
      </div>
    </div>
  );
});
