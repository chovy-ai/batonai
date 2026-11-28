import { cn } from '../../lib/cn';
import type { BannerVariant } from './banner';

export type BannerAppearance = 'page' | 'conversation' | 'conversation-error';

const appearanceStyles = {
  conversation: {
    root: 'baton-conversation min-h-9.5 rounded-(--baton-radius-notice) px-3.5 py-2 ring-shadow-divider [&_[data-slot=button]]:h-7 [&_[data-slot=button]]:px-3.5 [&_[data-slot=button]]:text-stream-action [&_[data-slot=button]]:font-semibold',
    body: 'grid min-w-0 flex-1 wrap-anywhere',
    title: 'text-stream-label/4.75 font-medium',
    description: 'text-caption/4.75 text-muted-foreground',
    inner: 'items-center gap-2',
    iconMargin: '',
    iconSize: 16,
  },
  'conversation-error': {
    root: 'baton-conversation min-h-15.5 rounded-(--baton-radius-notice) px-3.5 pt-2.5 pb-2.25 ring-shadow-danger',
    body: 'grid min-w-0 flex-1 gap-0.75 wrap-anywhere',
    title: 'text-label/5 font-semibold',
    description: 'text-stream-action/5 text-subtle-foreground',
    inner: 'items-start gap-2',
    iconMargin: 'mt-0.5',
    iconSize: 16,
  },
  page: {
    root: 'rounded-none ring-shadow-divider-bottom px-(--baton-page-padding-x) py-2',
    body: 'flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 wrap-anywhere',
    title: 'text-label font-medium',
    description: 'text-caption',
    inner: 'items-start gap-1.75',
    iconMargin: 'mt-0.5',
    iconSize: 16,
  },
};
const conversationVariants = {
  neutral: 'bg-sidebar text-subtle-foreground',
  info: 'ring-shadow-info text-accent-subtle',
  warning: 'ring-shadow-warning',
  destructive: 'ring-shadow-danger [&_p]:font-semibold',
};

function conversationDescriptionClass(
  appearance: BannerAppearance,
  variant: BannerVariant,
  description: boolean,
  action: boolean,
) {
  return appearance === 'conversation' && variant === 'destructive' && description && !action
    ? 'min-h-13.5'
    : undefined;
}

export function bannerLayout(
  appearance: BannerAppearance,
  variant: BannerVariant,
  description: boolean,
  action: boolean,
) {
  const layout = appearanceStyles[appearance];
  const conversation = appearance !== 'page';
  return {
    ...layout,
    root: cn(
      layout.root,
      conversation && conversationVariants[variant],
      conversationDescriptionClass(appearance, variant, description, action),
      appearance === 'conversation' && variant === 'neutral' && description && 'pe-3',
      appearance === 'conversation' &&
        variant === 'destructive' &&
        description &&
        '[&_[data-slot=button]]:w-[calc-size(max-content,round(down,size,1px))] [&_[data-slot=button]]:justify-start [&_[data-slot=button]>span]:-translate-y-[1.2px]',
    ),
    inner: cn(
      'flex min-w-0 flex-1 items-start gap-1.75',
      layout.inner,
      conversation && description && variant !== 'neutral' && 'items-start',
    ),
    iconMargin: cn(
      'shrink-0',
      layout.iconMargin,
      conversation && variant === 'neutral' && 'text-muted-foreground',
      appearance === 'conversation' && description && variant !== 'neutral' && 'mt-px',
    ),
    title: cn(
      layout.title,
      conversation &&
        (description
          ? variant !== 'neutral' && 'question-heading-baseline'
          : '-translate-y-[1.1px]'),
      appearance === 'conversation' &&
        variant === 'neutral' &&
        description &&
        'translate-y-[0.4px]',
    ),
    description: cn(
      layout.description,
      conversation && variant === 'destructive' && 'text-subtle-foreground',
      appearance === 'conversation'
        ? variant === 'neutral'
          ? 'translate-y-[1.1px]'
          : 'translate-y-[2.1px]'
        : appearance === 'conversation-error' && 'translate-y-[0.3px]',
    ),
    meta: cn(
      'ml-auto font-mono text-interaction text-muted-foreground',
      conversation && 'translate-y-[0.1px]',
      appearance === 'conversation-error' &&
        'self-start text-stream-timestamp/4.5 translate-y-[0.9px]',
      conversation && variant === 'neutral' && 'text-faint-foreground',
    ),
  };
}
