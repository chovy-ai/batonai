import { Autocomplete as AutocompletePrimitive } from '@base-ui/react/autocomplete';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const AutocompleteListVirtualized = memo(function AutocompleteListVirtualized({
  className,
  ...props
}: AutocompletePrimitive.List.Props) {
  return (
    <AutocompletePrimitive.List
      className={cn('size-full min-w-0', className)}
      data-slot="autocomplete-list"
      {...props}
    />
  );
});
