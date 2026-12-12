import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

const skeletonVariants = cva('bg-muted-foreground/15 motion-safe:animate-skeleton', {
  variants: {
    shape: {
      block: 'rounded-sm',
      card: 'rounded-lg',
      pill: 'rounded-full',
    },
  },
  defaultVariants: { shape: 'block' },
});

export const Skeleton = memo(function Skeleton({
  className,
  shape,
  ...props
}: ComponentProps<'div'> & VariantProps<typeof skeletonVariants>) {
  return (
    <div className={cn(skeletonVariants({ shape }), className)} data-slot="skeleton" {...props} />
  );
});
