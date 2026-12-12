import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { ScrollArea } from '../scroll-area/scroll-area';

export const ComboboxList = memo(function ComboboxList({
  className,
  scrollAreaClassName,
  ...props
}: ComboboxPrimitive.List.Props & {
  /** Put height caps here, not on `className`: a capped list never resizes, so the scrollbar goes stale. */
  scrollAreaClassName?: string;
}) {
  return (
    <ScrollArea className={scrollAreaClassName} observeContent scrollbarGutter scrollFade>
      <ComboboxPrimitive.List
        className={cn('not-empty:scroll-py-1 not-empty:px-1 not-empty:py-1', className)}
        data-slot="combobox-list"
        {...props}
      />
    </ScrollArea>
  );
});
