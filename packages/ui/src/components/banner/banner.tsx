import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, Info, TriangleAlert, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';

const bannerVariants = {
  neutral: {
    icon: Info,
    style: 'border-border bg-muted text-foreground',
  },
  info: {
    icon: Info,
    style: 'border-info-foreground/20 bg-info text-info-foreground',
  },
  warning: {
    icon: TriangleAlert,
    style: 'border-warning-foreground/20 bg-warning text-warning-foreground',
  },
  destructive: {
    icon: CircleAlert,
    style: 'border-destructive/20 bg-destructive-muted text-destructive',
  },
} as const;

export type BannerVariant = keyof typeof bannerVariants;

export interface BannerProps {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  variant?: BannerVariant;
  /** Replace the semantic icon with a spinner for ongoing recovery (e.g. reconnecting). */
  loading?: boolean;
  /** Optional dismiss handler. Omit for persistent non-dismissible states (offline/read-only). */
  onDismiss?: () => void;
  dismissLabel?: string;
  /** Live region urgency: defaults to 'assertive' for destructive, 'polite' otherwise. */
  announce?: 'polite' | 'assertive' | 'none';
}

export const Banner = memo(function Banner({
  title,
  description,
  action,
  variant = 'neutral',
  loading = false,
  onDismiss,
  dismissLabel,
  announce,
}: BannerProps) {
  const t = useTranslator(uiMessages);
  const resolvedDismissLabel = dismissLabel ?? t('dismissBanner');
  const { icon: Icon, style } = bannerVariants[variant];
  const resolvedAnnounce = announce ?? (variant === 'destructive' ? 'assertive' : 'polite');
  const role =
    resolvedAnnounce === 'assertive'
      ? 'alert'
      : resolvedAnnounce === 'polite'
        ? 'status'
        : undefined;

  return (
    <div
      data-slot="banner"
      data-variant={variant}
      className={cn(
        'flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-none border-b px-(--baton-page-padding-x) py-2',
        style,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2" role={role}>
        <span className="mt-0.5 shrink-0">
          {loading ? <Spinner size="sm" /> : <Icon aria-hidden="true" size={16} />}
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 wrap-anywhere">
          <p className="text-label font-medium">{title}</p>
          {description && <div className="text-caption">{description}</div>}
        </div>
      </div>
      {(action || onDismiss) && (
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {action}
          {onDismiss && (
            <TooltipProvider>
              <Tooltip content={resolvedDismissLabel}>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={resolvedDismissLabel}
                  onClick={onDismiss}
                >
                  <X aria-hidden="true" />
                </Button>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      )}
    </div>
  );
});
