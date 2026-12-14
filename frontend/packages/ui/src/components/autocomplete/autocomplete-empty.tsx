import { Autocomplete as AutocompletePrimitive } from '@base-ui/react/autocomplete';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const AutocompleteEmpty = memo(function AutocompleteEmpty({
  className,
  ...props
}: AutocompletePrimitive.Empty.Props) {
  return (
    <AutocompletePrimitive.Empty
      className={cn(
        'not-empty:p-2 text-center text-base text-muted-foreground sm:text-sm',
        className,
      )}
      data-slot="autocomplete-empty"
      {...props}
    />
  );
});
