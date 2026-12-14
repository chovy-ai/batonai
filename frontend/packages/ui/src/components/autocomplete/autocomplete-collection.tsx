import { Autocomplete as AutocompletePrimitive } from '@base-ui/react/autocomplete';
import { memo } from 'react';

export const AutocompleteCollection = memo(function AutocompleteCollection({
  ...props
}: AutocompletePrimitive.Collection.Props) {
  return <AutocompletePrimitive.Collection data-slot="autocomplete-collection" {...props} />;
});
