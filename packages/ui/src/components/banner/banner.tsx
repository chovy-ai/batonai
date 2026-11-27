import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, Inbox, Info, TriangleAlert, X } from '../../icons';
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
  appearance?: 'page' | 'conversation';
}

const appearanceStyles = {
  conversation: {
    root: 'baton-conversation min-h-8.5 rounded-(--baton-radius-stream-control) px-3 py-1.75 ring-shadow-divider [&_[data-slot=button]]:h-6 [&_[data-slot=button]]:px-3 [&_[data-slot=button]]:text-stream-detail [&_[data-slot=button]]:font-semibold [&_[data-slot=button]]:pb-0.75',
    body: 'grid min-w-0 flex-1 gap-px wrap-anywhere',
    title: '-translate-y-(--baton-stream-text-offset) text-caption font-medium',
    description: '-translate-y-(--baton-stream-text-offset) text-micro text-subtle-foreground',
    iconSize: 13,
  },
  page: {
    root: 'rounded-none border-b px-(--baton-page-padding-x) py-2',
    body: 'flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 wrap-anywhere',
    title: 'text-label font-medium',
    description: 'text-caption',
    iconSize: 16,
  },
};
const conversationVariants = {
  neutral: 'bg-sidebar text-subtle-foreground',
  info: 'ring-shadow-accent',
  warning: 'ring-shadow-warning',
  destructive: 'ring-shadow-danger [&_p]:font-semibold',
};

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
  const layout = appearanceStyles[appearance];
  const resolvedDismissLabel = dismissLabel ?? t('dismissBanner');
  const { icon: DefaultIcon, style } = bannerVariants[variant];
  const Icon = appearance === 'conversation' && variant === 'neutral' ? Inbox : DefaultIcon;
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
        'flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5',
        layout.root,
        style,
        appearance === 'conversation' && conversationVariants[variant],
        appearance === 'conversation' &&
          variant === 'destructive' &&
          description &&
          !action &&
          'min-h-13.5 [&_p]:-translate-y-0.75 [&_[data-slot=banner-description]]:text-stream-detail',
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-1.75" role={role}>
        <span className="mt-0.5 shrink-0">
          {loading ? (
            <span className="flex w-3.25">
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
      {meta && (
        <span
          className={cn(
            'ml-auto font-mono text-interaction text-muted-foreground',
            appearance === 'conversation' && '-translate-y-(--baton-stream-text-offset)',
            appearance === 'conversation' && variant === 'neutral' && 'text-faint-foreground',
          )}
        >
          {meta}
        </span>
      )}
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
