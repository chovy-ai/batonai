import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-[var(--baton-control-icon-gap)] whitespace-nowrap rounded-lg text-[length:var(--baton-type-label)] font-medium motion-safe:transition-colors motion-safe:active:not-disabled:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 disabled:aria-busy:opacity-100 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground hover:bg-primary-hover disabled:bg-muted disabled:text-muted-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary-hover',
        destructive: 'bg-destructive-muted text-destructive hover:bg-destructive-hover',
        outline: 'border border-border bg-card text-foreground hover:bg-muted',
        ghost: 'text-foreground hover:bg-muted',
        selected:
          'border border-transparent bg-selection font-semibold text-foreground hover:bg-selection-hover active:bg-selection-pressed',
        accent: 'bg-muted text-foreground hover:bg-secondary active:bg-secondary-hover',
        link: 'text-link underline-offset-4 hover:underline',
      },
      size: {
        inline:
          'h-4 gap-1 rounded-sm px-0.5 text-[length:var(--baton-type-caption)] [&_svg]:size-3',
        xs: 'h-[var(--baton-control-height-xs)] gap-[var(--baton-control-icon-gap-compact)] rounded-md px-[var(--baton-control-padding-compact)] text-[length:var(--baton-type-caption)] [&_svg]:size-3',
        default: 'h-[var(--baton-control-height-md)] px-[var(--baton-control-padding-standard)]',
        sm: 'h-[var(--baton-control-height-sm)] gap-[var(--baton-control-icon-gap-compact)] rounded-md px-[var(--baton-control-padding-standard)] [&_svg]:size-3.5',
        lg: 'h-[var(--baton-control-height-lg)] px-[var(--baton-control-padding-wide)]',
        'icon-xs': 'size-[var(--baton-control-height-xs)] rounded-md [&_svg]:size-3',
        'icon-sm': 'size-[var(--baton-control-height-sm)] rounded-md [&_svg]:size-3.5',
        icon: 'size-[var(--baton-control-height-md)]',
        'icon-lg': 'size-[var(--baton-control-height-lg)]',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

type ButtonVariants = VariantProps<typeof buttonVariants>;
type ButtonProps = WithoutStyleOverrides<ComponentProps<'button'>> & {
  asChild?: boolean;
  size?: NonNullable<ButtonVariants['size']>;
  variant?: NonNullable<ButtonVariants['variant']>;
};

export const Button = memo(function Button({
  asChild,
  size,
  type,
  variant,
  ...props
}: ButtonProps) {
  const Element = asChild ? Slot : 'button';
  return (
    <Element
      {...props}
      type={asChild ? type : (type ?? 'button')}
      data-slot="button"
      className={cn(buttonVariants({ variant, size }))}
    />
  );
});
