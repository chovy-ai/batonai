import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import {
  COMPOSER_BANNER_VARIANT_CLASSES,
  type ComposerBannerVariant,
} from './composer-banner-styles';

export interface ComposerBannerSurfaceProps extends ComponentProps<'div'> {
  readonly variant?: ComposerBannerVariant;
  readonly detached?: boolean;
}

export const ComposerBannerSurface = memo(function ComposerBannerSurface({
  variant = 'default',
  detached = false,
  className,
  ...props
}: ComposerBannerSurfaceProps) {
  return (
    <div
      data-composer-banner-surface={detached ? 'detached' : 'attached'}
      data-variant={variant}
      className={cn(
        'relative isolate border-0 bg-transparent shadow-none [--baton-composer-attached-tint:transparent]',
        COMPOSER_BANNER_VARIANT_CLASSES[variant],
        detached
          ? '[--baton-composer-attachment-overlap:0px] before:rounded-2xl'
          : '[--baton-composer-attachment-overlap:calc(1rem+1px)] before:rounded-t-2xl before:mask-t-from-transparent before:mask-t-from-4 before:mask-t-to-black before:mask-t-to-4',
        'before:pointer-events-none before:absolute before:inset-0 before:-z-1 before:border before:border-(--baton-composer-attached-outline)',
        'before:bg-(--baton-composer-attached-surface)/(--baton-glass-opacity) before:bg-linear-to-b before:from-(--baton-composer-attached-tint) before:to-(--baton-composer-attached-tint) before:backdrop-blur-(--baton-glass-blur) before:backdrop-saturate-(--baton-glass-saturation)',
        'before:shadow-composer dark:before:shadow-composer-dark',
        !detached &&
          'dark:supports-[(backdrop-filter:blur(1px))_or_(-webkit-backdrop-filter:blur(1px))]:before:bg-composer-seam-above',
        'not-supports-[((backdrop-filter:blur(1px))_or_(-webkit-backdrop-filter:blur(1px)))]:before:bg-(--baton-composer-attached-surface)',
        className,
      )}
      {...props}
    />
  );
});
