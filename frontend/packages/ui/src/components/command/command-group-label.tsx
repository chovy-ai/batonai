import { type ComponentProps, memo } from 'react';
import { AutocompleteGroupLabel } from '../autocomplete/autocomplete-group-label';

export const CommandGroupLabel = memo(function CommandGroupLabel({
  className,
  ...props
}: ComponentProps<typeof AutocompleteGroupLabel>) {
  return (
    <AutocompleteGroupLabel className={className} data-slot="command-group-label" {...props} />
  );
});
