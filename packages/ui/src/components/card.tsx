import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="card"
      className={cn(
        'flex flex-col gap-3 rounded-xl border border-border bg-card py-4 text-card-foreground shadow-card',
        className,
      )}
    />
  );
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="card-header"
      className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4', className)}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div {...props} data-slot="card-title" className={cn('text-sm font-semibold', className)} />
  );
}

export function CardAction({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} data-slot="card-action" className={cn('col-start-2', className)} />;
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} data-slot="card-content" className={cn('px-4', className)} />;
}
