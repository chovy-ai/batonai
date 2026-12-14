import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentPropsWithoutRef, memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { LoaderCircle } from '../../icons';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';

const spinnerVariants = cva('motion-safe:visible-animate-spin', {
  variants: {
    size: {
      xs: 'size-3',
      sm: 'size-3.5',
      md: 'size-4',
      lg: 'size-5',
    },
    tone: {
      current: '',
      muted: 'text-muted-foreground',
    },
  },
  defaultVariants: { tone: 'current' },
});

export const Spinner = memo(function Spinner({
  className,
  size,
  tone,
  ...props
}: ComponentPropsWithoutRef<typeof LoaderCircle> & VariantProps<typeof spinnerVariants>) {
  const t = useTranslator(uiMessages);
  return (
    <LoaderCircle
      aria-label={t('loading')}
      ref={observeVisibleAnimation}
      className={cn(spinnerVariants({ size, tone }), className)}
      role="status"
      {...props}
    />
  );
});
