import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

const emptySizeClassName = {
  compact:
    'min-h-64 gap-4 p-6 md:p-10 [&_[data-slot=empty-media]]:mb-0 [&_[data-slot=empty-title]]:text-[1.0625rem] [&_[data-slot=empty-title]]:leading-6 [&_[data-slot=empty-description]]:text-[0.8125rem] [&_[data-slot=empty-description]]:leading-[1.125rem]',
  default: 'gap-6 p-6 md:p-12',
  hero: 'gap-6 p-6 md:p-12 [&_[data-slot=empty-title]]:text-2xl sm:[&_[data-slot=empty-title]]:text-3xl',
} as const;

export const Empty = memo(function Empty({
  className,
  size = 'default',
  ...props
}: ComponentProps<'div'> & { size?: keyof typeof emptySizeClassName }) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col items-center justify-center text-balance text-center',
        emptySizeClassName[size],
        className,
      )}
      data-slot="empty"
      {...props}
    />
  );
});
