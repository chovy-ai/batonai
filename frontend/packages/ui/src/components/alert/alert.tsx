import { cva, type VariantProps } from 'class-variance-authority';
import {
  Children,
  type ComponentProps,
  isValidElement,
  memo,
  type ReactElement,
  type ReactNode,
} from 'react';
import { cn } from '../../lib/cn';

const alertVariants = cva('relative rounded-xl border px-3.5 py-3 text-card-foreground text-sm', {
  defaultVariants: {
    size: 'default',
    surface: 'default',
    variant: 'default',
  },
  variants: {
    size: {
      default: '',
      compact: 'px-3 py-2 text-xs [&_[data-slot=alert-description]]:gap-2',
    },
    surface: {
      default: '',
      glass: 'alert-glass',
    },
    variant: {
      default: 'bg-transparent dark:bg-input/32 [&_svg]:text-muted-foreground',
      sidebar:
        'rounded-lg border-sidebar-border bg-sidebar-control-surface px-2 py-1.5 text-[11px] leading-4 [&_[data-slot=alert-description]]:block [&_[data-slot=alert-description]]:text-sidebar-muted-foreground',
      error:
        'border-error/32 bg-error-surface text-error-foreground [&_[data-slot=alert-description]]:text-error-foreground dark:[&_[data-slot=alert-description]]:text-error-foreground/80 [&_svg]:text-error',
      info: 'border-info/32 bg-info/4 [&_svg]:text-info',
      success: 'border-success/32 bg-success/4 [&_svg]:text-success',
      warning:
        'border-warning/32 bg-warning-surface text-warning-foreground [&_[data-slot=alert-description]]:text-warning-foreground dark:[&_[data-slot=alert-description]]:text-warning-foreground/80 [&_svg]:text-warning',
    },
  },
});

function alertChildSlot(child: ReactElement): string | undefined {
  const propsSlot = (child.props as Record<string, string | undefined>)['data-slot'];
  if (propsSlot) {
    return propsSlot;
  }

  const type = child.type as {
    displayName?: string;
    name?: string;
    type?: { displayName?: string; name?: string };
  };
  const resolvedName = type.displayName ?? type.name ?? type.type?.displayName ?? type.type?.name;
  switch (resolvedName) {
    case 'AlertAction':
      return 'alert-action';
    case 'AlertTitle':
      return 'alert-title';
    case 'AlertDescription':
      return 'alert-description';
    default:
      return undefined;
  }
}

export const Alert = memo(function Alert({
  className,
  variant,
  size,
  surface,
  controlAlignment = 'center',
  children,
  ...props
}: ComponentProps<'div'> &
  VariantProps<typeof alertVariants> & {
    controlAlignment?: 'center' | 'first-line';
  }) {
  const icon: ReactNode[] = [];
  const content: ReactNode[] = [];
  const action: ReactNode[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) {
      content.push(child);
      return;
    }
    const slot = alertChildSlot(child);
    if (slot === 'alert-action') {
      action.push(child);
    } else if (slot === 'alert-title' || slot === 'alert-description') {
      content.push(child);
    } else {
      icon.push(child);
    }
  });

  return (
    <div
      className={cn(alertVariants({ size, surface, variant }), className)}
      data-slot="alert"
      data-variant={variant ?? 'default'}
      role="alert"
      {...props}
    >
      <div
        className={cn(
          'flex flex-wrap gap-2',
          controlAlignment === 'first-line' ? 'items-start' : 'items-center',
          controlAlignment === 'first-line' &&
            action.length > 0 &&
            'min-h-7 pt-1 sm:min-h-6 sm:pt-0.5',
        )}
      >
        {icon.length > 0 && (
          <div
            className={cn(
              'flex shrink-0 items-center justify-center',
              controlAlignment === 'first-line'
                ? 'h-lh w-4 [&>svg]:size-4'
                : 'size-4 [&>svg]:size-full',
            )}
          >
            {icon}
          </div>
        )}
        {content.length > 0 && (
          <div className="flex min-w-0 grow basis-[min(10rem,calc(100%-1.5rem))] flex-col gap-0.5">
            {content}
          </div>
        )}
        {action.length > 0 && (
          <div
            className={cn(
              'ml-auto flex shrink-0 items-center',
              controlAlignment === 'first-line' ? 'h-lh self-start' : 'self-center',
            )}
          >
            {action}
          </div>
        )}
      </div>
    </div>
  );
});
