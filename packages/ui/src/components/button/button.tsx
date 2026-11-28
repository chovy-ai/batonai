import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-(--baton-control-icon-gap) rounded-md text-body font-medium whitespace-nowrap motion-safe:transition-[background-color,color,scale] motion-safe:active:not-disabled:not-aria-haspopup:scale-[0.97] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60 disabled:aria-busy:opacity-100 max-sm:text-section [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        'conversation-new':
          'bg-(--baton-surface-conversation-new) text-foreground hover:bg-secondary-hover',
        default:
          'bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:outline-primary-foreground disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:aria-busy:bg-primary disabled:aria-busy:text-primary-foreground',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary-hover active:bg-selection-pressed',
        destructive:
          'bg-destructive-muted text-destructive ring-shadow-danger hover:bg-destructive-hover active:bg-destructive-hover forced-colors:border forced-colors:border-destructive/20',
        outline:
          'bg-input text-foreground ring-shadow-control hover:bg-muted active:bg-secondary forced-colors:border forced-colors:border-control',
        ghost: 'text-foreground hover:bg-selection active:bg-selection-hover',
        subtle:
          'text-muted-foreground hover:bg-selection hover:text-foreground active:bg-selection-hover [&[aria-haspopup][aria-expanded="true"]]:bg-selection [&[aria-haspopup][aria-expanded="true"]]:text-foreground',
        pill: 'bg-selection-soft text-foreground hover:bg-selection active:bg-selection-hover [&[aria-haspopup][aria-expanded="true"]]:bg-selection',
        tray: 'font-normal bg-transparent text-muted-foreground hover:bg-tray-pill-active hover:text-foreground hover:ring-shadow-divider [&[aria-haspopup][aria-expanded="true"]]:bg-tray-pill-active [&[aria-haspopup][aria-expanded="true"]]:text-foreground [&[aria-haspopup][aria-expanded="true"]]:ring-shadow-divider forced-colors:border forced-colors:border-transparent forced-colors:hover:border-divider',
        selected:
          'bg-selection font-semibold text-foreground hover:bg-selection-hover active:bg-selection-pressed',
        accent: 'bg-muted text-foreground hover:bg-secondary-hover active:bg-selection',
        link: 'text-link underline-offset-4 hover:underline',
      },
      size: {
        'conversation-new':
          'h-8 w-full justify-between rounded-(--baton-radius-stream-control) pr-2 pl-2.25 text-body font-medium',
        inline:
          "h-4 gap-1 rounded-sm px-0.5 text-caption max-sm:text-caption [&_svg:not([class*='size-'])]:size-3",
        compact:
          "h-6 gap-1 px-2.25 text-task-meta max-sm:text-task-meta [&_svg:not([class*='size-'])]:size-3",
        'compact-wide':
          "h-6 min-w-24 gap-1 px-2.25 text-task-meta max-sm:text-task-meta [&_svg:not([class*='size-'])]:size-3",
        segment:
          "h-5.5 gap-1 px-2 text-task-meta max-sm:text-task-meta [&_svg:not([class*='size-'])]:size-3",
        toolbar:
          "h-7 gap-1 px-3 text-task-body max-sm:text-task-body [&_svg:not([class*='size-'])]:size-3",
        'inline-compact':
          "h-3.5 gap-1 rounded-sm p-0 text-micro max-sm:text-micro [&_svg:not([class*='size-'])]:size-3",
        list: 'h-auto min-h-11.5 rounded-lg px-2.5 py-2 text-micro max-sm:text-micro',
        xs: "h-[var(--baton-control-height-xs)] gap-(--baton-control-icon-gap-compact) px-[var(--baton-control-padding-compact)] text-caption max-sm:text-body [&_svg:not([class*='size-'])]:size-3.5",
        default: 'h-[var(--baton-control-height-md)] px-[var(--baton-control-padding-standard)]',
        sm: 'h-[var(--baton-control-height-sm)] gap-1.5 px-(--baton-control-padding-compact)',
        lg: 'h-[var(--baton-control-height-lg)] rounded-lg px-[var(--baton-control-padding-wide)]',
        'icon-2xs': 'size-5 [&_svg:not([class*="size-"])]:size-3.5',
        'icon-xs': "size-[var(--baton-control-height-xs)] [&_svg:not([class*='size-'])]:size-3.5",
        'icon-sm': 'size-[var(--baton-control-height-sm)]',
        icon: 'size-[var(--baton-control-height-md)]',
        'icon-lg': 'size-[var(--baton-control-height-lg)] rounded-lg',
      },
      shape: {
        default: '',
        pill: 'rounded-full',
      },
    },
    defaultVariants: { variant: 'default', size: 'default', shape: 'default' },
  },
);

type ButtonVariants = VariantProps<typeof buttonVariants>;
type ButtonProps = WithoutStyleOverrides<ComponentProps<'button'>> & {
  asChild?: boolean;
  shape?: NonNullable<ButtonVariants['shape']>;
  size?: NonNullable<ButtonVariants['size']>;
  variant?: NonNullable<ButtonVariants['variant']>;
};

export const Button = memo(function Button({
  asChild,
  shape,
  size,
  type,
  variant,
  ...props
}: ButtonProps) {
  const Element = asChild ? Slot : 'button';
  return (
    <Element
      type={asChild ? type : (type ?? 'button')}
      data-slot="button"
      {...props}
      className={cn(buttonVariants({ variant, size, shape }))}
    />
  );
});
