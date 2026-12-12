import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { AutocompleteList } from '../autocomplete/autocomplete-list';

export const CommandList = memo(function CommandList({
  className,
  ...props
}: ComponentProps<typeof AutocompleteList>) {
  return (
    <AutocompleteList
      className={cn('not-empty:scroll-py-2 not-empty:p-2', className)}
      data-slot="command-list"
      {...props}
    />
  );
});
