import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentPropsWithoutRef, memo } from 'react';
import { RefreshCw } from '../../icons';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';

const refreshIconVariants = cva('', {
  variants: {
    size: {
      xs: 'size-3',
      sm: 'size-3.5',
      md: 'size-4',
      lg: 'size-5',
    },
  },
});

export const RefreshIcon = memo(function RefreshIcon({
  refreshing = false,
  className,
  size,
  ...props
}: ComponentPropsWithoutRef<typeof RefreshCw> &
  VariantProps<typeof refreshIconVariants> & { refreshing?: boolean }) {
  return (
    <RefreshCw
      aria-hidden
      ref={refreshing ? observeVisibleAnimation : undefined}
      className={cn(
        refreshIconVariants({ size }),
        refreshing && 'motion-safe:visible-animate-spin',
        className,
      )}
      {...props}
    />
  );
});
