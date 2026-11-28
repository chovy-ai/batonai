import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, Inbox, Info, TriangleAlert, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Spinner } from '../spinner/spinner';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { type BannerAppearance, bannerLayout } from './banner-styles';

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
  icon?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  meta?: ReactNode;
  variant?: BannerVariant;
  /** Replace the semantic icon with a spinner for ongoing recovery (e.g. reconnecting). */
  loading?: boolean;
  /** Optional dismiss handler. Omit for persistent non-dismissible states (offline/read-only). */
  onDismiss?: () => void;
  dismissLabel?: string;
  /** Live region urgency: defaults to 'assertive' for destructive, 'polite' otherwise. */
  announce?: 'polite' | 'assertive' | 'none';
  appearance?: BannerAppearance;
}

export const Banner = memo(function Banner({
  title,
  icon,
  description,
  action,
  meta,
  variant = 'neutral',
  loading = false,
  onDismiss,
  dismissLabel,
  announce,
  appearance = 'page',
}: BannerProps) {
  const t = useTranslator(uiMessages);
  const layout = bannerLayout(appearance, variant, Boolean(description), Boolean(action));
  const conversation = appearance !== 'page';
  const resolvedDismissLabel = dismissLabel ?? t('dismissBanner');
  const { icon: DefaultIcon, style } = bannerVariants[variant];
  const Icon = conversation && variant === 'neutral' ? Inbox : DefaultIcon;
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
      className={cn('flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5', style, layout.root)}
    >
      <div className={layout.inner} role={role}>
        <span className={layout.iconMargin}>
          {loading ? (
            <span className={cn('flex w-3.25', conversation && 'w-4 [&_svg]:size-4')}>
              <Spinner size="sm" />
            </span>
          ) : (
            (icon ?? <Icon aria-hidden="true" size={layout.iconSize} />)
          )}
        </span>
        <div className={layout.body}>
          <p className={layout.title}>{title}</p>
          {description && (
            <div data-slot="banner-description" className={layout.description}>
              {description}
            </div>
          )}
        </div>
      </div>
      {meta && <span className={layout.meta}>{meta}</span>}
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
