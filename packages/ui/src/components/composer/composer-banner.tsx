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
  readonly density?: 'default' | 'comfortable' | 'spacious';
  readonly detached?: boolean;
  readonly attached?: boolean;
  readonly icon?: ReactNode;
  readonly label?: ReactNode;
  readonly description?: ReactNode;
  readonly contentTooltip?: string;
  readonly actions?: ReactNode;
  readonly dismissLabel?: string;
  readonly onDismiss?: () => void;
  readonly children?: ReactNode;
  readonly className?: string;
}

const ICON_TONE_BY_VARIANT: Readonly<Record<ComposerBannerVariant, string>> = {
  default: 'text-muted-foreground',
  info: 'text-info-foreground',
  success: 'text-success-foreground',
  warning: 'text-warning-foreground',
  error: 'text-error-foreground',
};

export const ComposerBanner = memo(function ComposerBanner({
  variant = 'default',
  density = 'default',
  detached = false,
  attached = !detached,
  icon,
  label,
  description,
  contentTooltip,
  actions,
  dismissLabel,
  onDismiss,
  children,
  className,
}: ComposerBannerProps) {
  const labelNode = (
    <span className="min-w-0 truncate text-xs font-medium text-foreground">{label}</span>
  );

  const surface = (
    <ComposerBannerSurface
      data-slot="composer-banner"
      role={variant === 'error' || variant === 'warning' ? 'alert' : undefined}
      variant={variant}
      detached={detached}
      className={cn(
        'min-w-0 px-1.5 py-(--composer-banner-padding-block) text-xs leading-4 after:block after:h-(--baton-composer-attachment-overlap)',
        '[--composer-banner-icon-column:--spacing(6)] [--composer-banner-padding-block:--spacing(1)]',
        density === 'comfortable' && '[--composer-banner-padding-block:--spacing(1.25)]',
        density === 'spacious' && 'px-3 [--composer-banner-padding-block:--spacing(3)]',
        density !== 'spacious' && [
          '[&>[data-composer-banner-row]:first-child>[data-slot=composer-banner-actions]>[data-slot=button]:last-child]:rounded-se-xl',
          'data-[composer-banner-surface=detached]:[&>[data-composer-banner-row]:only-child>[data-slot=composer-banner-actions]>[data-slot=button]:last-child]:rounded-ee-xl',
        ],
        className,
      )}
    >
      {children ?? (
        <div
          data-composer-banner-row="true"
          className="grid min-h-(--composer-banner-icon-column) w-full min-w-0 grid-cols-[var(--composer-banner-icon-column)_minmax(0,1fr)_auto] items-center gap-x-1 text-start"
        >
          {icon ? (
            <span
              aria-hidden
              data-slot="composer-banner-icon"
              className={cn(
                'flex w-(--composer-banner-icon-column) shrink-0 items-center justify-center [&>svg]:size-3.5',
                ICON_TONE_BY_VARIANT[variant],
              )}
            >
              {icon}
            </span>
          ) : (
            <span aria-hidden className="w-1.5" />
          )}
          <span data-slot="composer-banner-content" className="flex min-w-0 items-center gap-1.5">
            {contentTooltip ? (
              <SharedTooltipTrigger label={contentTooltip} side="top" className="max-w-sm">
                {labelNode}
              </SharedTooltipTrigger>
            ) : (
              labelNode
            )}
            {description ? (
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {description}
              </span>
            ) : null}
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
                  className="size-6 text-muted-foreground hover:text-foreground"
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
