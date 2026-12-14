import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const MenuItemDetail = memo(function MenuItemDetail({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      className={cn('ms-auto shrink-0 ps-4 text-secondary-label tabular-nums', className)}
      data-slot="menu-item-detail"
      {...props}
    />
  );
});
