import { type ComponentProps, memo } from 'react';
import { AutocompleteGroup } from '../autocomplete/autocomplete-group';

export const CommandGroup = memo(function CommandGroup({
  className,
  ...props
}: ComponentProps<typeof AutocompleteGroup>) {
  return <AutocompleteGroup className={className} data-slot="command-group" {...props} />;
});
