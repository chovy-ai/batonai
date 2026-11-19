import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const CardContent = memo(function CardContent({
  className,
  ...props
}: ComponentProps<'div'>) {
  return <div {...props} data-slot="card-content" className={cn('px-4', className)} />;
});
