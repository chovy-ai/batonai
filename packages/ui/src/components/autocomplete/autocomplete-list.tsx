import { Autocomplete as AutocompletePrimitive } from '@base-ui/react/autocomplete';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { ScrollArea } from '../scroll-area/scroll-area';

export const AutocompleteList = memo(function AutocompleteList({
  className,
  scrollAreaClassName,
  ...props
}: AutocompletePrimitive.List.Props & {
  /** Put height caps here, not on `className`: a capped list never resizes, so the scrollbar goes stale. */
  scrollAreaClassName?: string;
}) {
  return (
    // A flex column lets the viewport shrink with a height-capped parent instead of overflowing it.
    <ScrollArea
      className={cn('flex flex-col', scrollAreaClassName)}
      observeContent
      scrollbarGutter
      scrollFade
    >
      <AutocompletePrimitive.List
        className={cn('not-empty:scroll-py-1 not-empty:p-1', className)}
        data-slot="autocomplete-list"
        {...props}
      />
    </ScrollArea>
  );
});
