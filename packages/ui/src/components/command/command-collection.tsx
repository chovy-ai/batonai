import { type ComponentProps, memo } from 'react';
import { AutocompleteCollection } from '../autocomplete/autocomplete-collection';

export const CommandCollection = memo(function CommandCollection({
  ...props
}: ComponentProps<typeof AutocompleteCollection>) {
  return <AutocompleteCollection data-slot="command-collection" {...props} />;
});
