import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { AutocompleteListVirtualized } from '../autocomplete/autocomplete-list-virtualized';

export const CommandListVirtualized = memo(function CommandListVirtualized({
  className,
  ...props
}: ComponentProps<typeof AutocompleteListVirtualized>) {
  return (
    <AutocompleteListVirtualized
      className={cn('flex max-h-[inherit] min-h-0 flex-col', className)}
      data-slot="command-list"
      {...props}
    />
  );
});
