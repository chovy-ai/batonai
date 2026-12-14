import { type ComponentProps, memo } from 'react';
import { AutocompleteListHeading } from '../autocomplete/autocomplete-list-heading';

export const CommandListHeading = memo(function CommandListHeading({
  className,
  ...props
}: ComponentProps<typeof AutocompleteListHeading>) {
  return (
    <AutocompleteListHeading className={className} data-slot="command-group-label" {...props} />
  );
});
