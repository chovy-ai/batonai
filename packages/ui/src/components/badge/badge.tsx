import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

const badgeVariants = cva(
  'inline-flex w-fit items-center gap-1 rounded-sm border border-transparent font-medium whitespace-nowrap max-sm:text-body',
  {
    variants: {
      variant: {
        default: 'bg-secondary text-secondary-foreground',
        secondary: 'bg-muted text-muted-foreground',
        info: 'bg-accent-surface text-accent-subtle',
        success: 'bg-success text-success-foreground',
        warning: 'bg-warning text-warning-foreground',
        destructive: 'bg-destructive-muted text-destructive',
        outline: 'border-border text-muted-foreground',
      },
      size: {
        default: 'px-1.5 py-0.5 text-caption',
        xs: 'px-1.5 py-0.5 text-[10px] leading-tight',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export const Badge = memo(function Badge({
  className,
  variant,
  size,
  ...props
}: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      {...props}
      data-slot="badge"
      className={cn(badgeVariants({ variant, size }), className)}
    />
  );
});
