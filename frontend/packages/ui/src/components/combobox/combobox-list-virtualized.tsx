import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const ComboboxListVirtualized = memo(function ComboboxListVirtualized({
  className,
  flush = false,
  ...props
}: ComboboxPrimitive.List.Props & {
  /** Lets the inner virtualizer own list padding and scrollbar gutters directly. */
  flush?: boolean;
}) {
  return (
    <ComboboxPrimitive.List
      className={cn('size-full min-w-0', !flush && 'not-empty:px-1 not-empty:py-1', className)}
      data-slot="combobox-list"
      {...props}
    />
  );
});
