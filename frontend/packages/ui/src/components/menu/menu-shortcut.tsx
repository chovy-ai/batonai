import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const MenuShortcut = memo(function MenuShortcut({
  className,
  ...props
}: ComponentProps<'kbd'>) {
  return (
    <kbd
      className={cn(
        'ms-auto font-medium font-sans text-secondary-label text-xs tracking-widest',
        className,
      )}
      data-slot="menu-shortcut"
      {...props}
    />
  );
});
