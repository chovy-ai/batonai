import { memo, type ReactNode } from 'react';
import { X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ComposerBannerAttachment } from './composer-banner-attachment';
import type { ComposerBannerVariant } from './composer-banner-styles';
import { ComposerBannerSurface } from './composer-banner-surface';

export interface ComposerBannerProps {
  readonly variant?: ComposerBannerVariant;
  readonly detached?: boolean;
  readonly attached?: boolean;
  readonly icon?: ReactNode;
  readonly label?: ReactNode;
  readonly contentTooltip?: string;
  readonly actions?: ReactNode;
  readonly dismissLabel?: string;
  readonly onDismiss?: () => void;
  readonly children?: ReactNode;
  readonly className?: string;
}

export const ComposerBanner = memo(function ComposerBanner({
  variant = 'default',
  detached = false,
  attached = !detached,
  icon,
  label,
  contentTooltip,
  actions,
  dismissLabel,
  onDismiss,
  children,
  className,
}: ComposerBannerProps) {
  const labelNode = <span className="min-w-0 truncate text-xs text-foreground">{label}</span>;

  const surface = (
    <ComposerBannerSurface
      data-slot="composer-banner"
      variant={variant}
      detached={detached}
      className={cn(
        'min-w-0 px-2 py-1 text-xs leading-4 after:block after:h-(--baton-composer-attachment-overlap)',
        className,
      )}
    >
      {children ?? (
        <div
          data-composer-banner-row="true"
          className="grid min-h-6 w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-1.5 text-start"
        >
          {icon ? (
            <span
              aria-hidden
              data-slot="composer-banner-icon"
              className="flex size-5 shrink-0 items-center justify-center text-muted-foreground [&>svg]:size-3.5"
            >
              {icon}
            </span>
          ) : (
            <span aria-hidden className="w-0" />
          )}
          <span data-slot="composer-banner-content" className="flex min-w-0 items-center gap-1.5">
            {contentTooltip ? (
              <SharedTooltipTrigger label={contentTooltip} side="top" className="max-w-sm">
                {labelNode}
              </SharedTooltipTrigger>
            ) : (
              labelNode
            )}
          </span>
          <span
            data-slot="composer-banner-actions"
            className="flex shrink-0 items-center justify-end gap-1"
          >
            {actions}
            {onDismiss && dismissLabel ? (
              <SharedTooltipTrigger label={dismissLabel} side="top">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={dismissLabel}
                  onClick={onDismiss}
                  className="size-6 rounded-lg text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden />
                </Button>
              </SharedTooltipTrigger>
            ) : null}
          </span>
        </div>
      )}
    </ComposerBannerSurface>
  );

  if (attached && !detached) {
    return <ComposerBannerAttachment>{surface}</ComposerBannerAttachment>;
  }

  return surface;
});
