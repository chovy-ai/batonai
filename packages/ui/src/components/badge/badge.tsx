import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

const badgeVariants = cva(
  'inline-flex w-fit items-center gap-1 rounded-sm font-medium whitespace-nowrap max-sm:text-body',
  {
    variants: {
      variant: {
        soft: 'bg-soft-chip text-muted-foreground',
        mcp: 'bg-mcp text-mcp-foreground',
        raised: 'bg-raised text-muted-foreground ring-shadow-control',
        default: 'bg-secondary text-secondary-foreground',
        secondary: 'bg-muted text-muted-foreground',
        info: 'bg-accent-surface text-accent-subtle',
        success: 'bg-success text-success-foreground',
        warning: 'bg-warning text-warning-foreground',
        destructive: 'bg-destructive-muted text-destructive',
        outline: 'ring-shadow-control text-muted-foreground',
      },
      size: {
        tag: 'h-4.75 rounded-(--baton-radius-thumbnail) px-1.75 text-micro',
        local: 'h-5 rounded-sm px-1.75 text-micro',
        pill: 'h-5.5 rounded-full px-2 text-task-chip',
        meta: 'h-5.5 rounded-md px-2 text-task-chip',
        count: 'h-4.5 rounded-full px-1.5 text-micro',
        counter: 'h-5 rounded-full px-1.75 font-mono text-micro font-normal',
        index: 'h-5 rounded-(--baton-radius-thumbnail) px-1.75 text-micro font-normal',
        document: 'h-6.5 min-w-[70.5px] shrink-0 gap-1.5 rounded-md px-2 text-task-chip',
        default: 'px-1.5 py-0.5 text-caption',
        xs: 'px-1.5 py-0.5 text-micro leading-tight',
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
