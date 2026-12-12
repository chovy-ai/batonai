import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const MenuItemLabel = memo(function MenuItemLabel({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      data-slot="menu-item-label"
      className={cn(
        'min-w-0 truncate in-data-[density=touch]:[text-box:trim-both_cap_alphabetic] supports-[text-box:trim-both_cap_alphabetic]:in-data-[density=touch]:py-[0.5em]',
        className,
      )}
      {...props}
    />
  );
});
