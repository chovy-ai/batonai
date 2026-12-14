import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { GROUP_LABEL_CLASS_NAME } from './autocomplete-shared';

export const AutocompleteListHeading = memo(function AutocompleteListHeading({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(GROUP_LABEL_CLASS_NAME, className)}
      data-slot="autocomplete-group-label"
      role="presentation"
      {...props}
    />
  );
});
