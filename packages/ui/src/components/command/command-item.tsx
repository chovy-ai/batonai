import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { AutocompleteItem } from '../autocomplete/autocomplete-item';

export const CommandItem = memo(function CommandItem({
  className,
  active,
  ...props
}: ComponentProps<typeof AutocompleteItem> & { active?: boolean }) {
  return (
    <AutocompleteItem
      className={cn(
        'rounded-lg py-1.5 data-selected:bg-(--contrast-command-selected) data-highlighted:bg-(--contrast-command-highlight) data-highlighted:text-foreground [&[data-highlighted][data-selected]]:bg-(--contrast-command-highlight) [&[data-highlighted][data-selected]]:text-foreground',
        active &&
          'forced-colors:bg-[Highlight]! forced-colors:text-[HighlightText]! forced-colors:forced-color-adjust-none forced-colors:[&_*]:text-[HighlightText]! forced-colors:[&_[data-slot=kbd]]:bg-transparent!',
        active !== undefined &&
          'cursor-pointer hover:bg-transparent hover:text-inherit data-highlighted:bg-transparent data-highlighted:text-inherit data-selected:bg-transparent data-selected:text-inherit [&[data-highlighted][data-selected]]:bg-transparent [&[data-highlighted][data-selected]]:text-inherit',
        active && 'bg-accent! text-accent-foreground!',
        className,
      )}
      data-active={active || undefined}
      data-slot="command-item"
      {...props}
    />
  );
});
