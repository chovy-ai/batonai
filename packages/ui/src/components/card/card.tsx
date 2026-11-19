import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const Card = memo(function Card({ className, ...props }: ComponentProps<'div'>) {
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
});
