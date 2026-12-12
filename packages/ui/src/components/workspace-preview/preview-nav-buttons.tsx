import { memo } from 'react';
import { ArrowLeft, ArrowRight } from '../../icons';
import { Button } from '../button/button';
import { RefreshIcon } from '../refresh-icon/refresh-icon';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface PreviewNavButtonsProps {
  readonly showNavigation: boolean;
  readonly canGoBack: boolean;
  readonly canGoForward: boolean;
  readonly loading: boolean;
  readonly refreshDisabled: boolean;
  readonly navigationLabel: string;
  readonly backLabel: string;
  readonly forwardLabel: string;
  readonly refreshLabel: string;
  readonly onBack?: () => void;
  readonly onForward?: () => void;
  readonly onRefreshOrStop: () => void;
}

export const PreviewNavButtons = memo(function PreviewNavButtons({
  showNavigation,
  canGoBack,
  canGoForward,
  loading,
  refreshDisabled,
  navigationLabel,
  backLabel,
  forwardLabel,
  refreshLabel,
  onBack,
  onForward,
  onRefreshOrStop,
}: PreviewNavButtonsProps) {
  return (
    <fieldset aria-label={navigationLabel} className="m-0 flex items-center gap-0.5 border-0 p-0">
      {showNavigation ? (
        <>
          <SharedTooltipTrigger label={backLabel} side="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={!canGoBack}
              aria-label={backLabel}
              onClick={onBack}
            >
              <ArrowLeft className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger label={forwardLabel} side="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={!canGoForward}
              aria-label={forwardLabel}
              onClick={onForward}
            >
              <ArrowRight className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
        </>
      ) : null}
      <SharedTooltipTrigger label={refreshLabel} side="bottom">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          disabled={refreshDisabled}
          aria-label={refreshLabel}
          onClick={onRefreshOrStop}
        >
          <RefreshIcon refreshing={loading} className="size-3.5" />
        </Button>
      </SharedTooltipTrigger>
    </fieldset>
  );
});
