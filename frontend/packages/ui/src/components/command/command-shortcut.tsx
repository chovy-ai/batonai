import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { Kbd } from '../kbd/kbd';
import { KbdGroup } from '../kbd/kbd-group';

export const CommandShortcut = memo(function CommandShortcut({
  className,
  children,
  ...props
}: ComponentProps<'kbd'>) {
  // "Ctrl+Shift+N" and "⌘⇧N" become one key each; a trailing "+" is the plus key itself.
  const keys =
    typeof children === 'string' ? children.split(/\+(?!$)|(?<=[⌃⌥⇧⌘])/).filter(Boolean) : null;
  return (
    <KbdGroup className={cn('ms-auto shrink-0', className)} data-slot="command-shortcut" {...props}>
      {keys
        ? keys.map((key, index) => <Kbd key={index === keys.length - 1 ? 'key' : key}>{key}</Kbd>)
        : children}
    </KbdGroup>
  );
});
