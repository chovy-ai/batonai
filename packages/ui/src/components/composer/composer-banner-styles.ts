import { cn } from '../../lib/cn';

export type ComposerBannerVariant = 'default' | 'error' | 'info' | 'success' | 'warning';

export const COMPOSER_SURFACE_OUTLINE_CLASS =
  'after:pointer-events-none after:absolute after:inset-0 after:rounded-(--baton-radius-inherit) after:border after:border-(--baton-composer-outline) dark:after:inset-shadow-2xs dark:after:inset-shadow-(color:--baton-composer-highlight)';

export const COMPOSER_BANNER_VARIANT_CLASSES: Readonly<Record<ComposerBannerVariant, string>> = {
  default: '',
  info: '[--baton-composer-attached-outline:var(--baton-composer-attached-info-outline)] [--baton-composer-attached-tint:var(--baton-composer-attached-info-tint)]',
  success: '',
  warning:
    '[--baton-composer-attached-outline:var(--baton-composer-attached-warning-outline)] [--baton-composer-attached-tint:var(--baton-composer-attached-warning-tint)]',
  error:
    '[--baton-composer-attached-outline:var(--baton-composer-attached-error-outline)] [--baton-composer-attached-tint:var(--baton-composer-attached-error-tint)]',
};

export const COMPOSER_BANNER_ATTACHMENT_CLASS = cn(
  'mx-auto -mb-[calc(1rem+1px)] w-[calc(100%-2*var(--baton-composer-drawer-inset))]',
  '[&:has(+[data-slot=composer-banner-attachment])]:[--baton-composer-attached-seam:transparent]',
  '[&+[data-slot=composer-banner-attachment]_[data-composer-banner-surface=attached]]:before:rounded-none',
  '[&+[data-slot=composer-banner-attachment]_[data-composer-banner-surface=attached]]:before:border-t-0',
);
