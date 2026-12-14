import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export type ContextChipLabelProps = ComponentProps<'span'>;

export const ContextChipLabel = memo(function ContextChipLabel({
  className,
  ...props
}: ContextChipLabelProps) {
  return (
    <span
      className={cn(
        'block min-w-0 self-baseline overflow-x-clip text-ellipsis whitespace-nowrap underline decoration-transparent decoration-1 underline-offset-[0.2em] transition-colors motion-reduce:transition-none [:is(button:enabled,a):hover>&]:decoration-current',
        className,
      )}
      data-slot="context-chip-label"
      {...props}
    />
  );
});
