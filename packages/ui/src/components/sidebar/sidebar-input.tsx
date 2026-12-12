import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import { Input } from '../input/input';

export const SidebarInput = memo(function SidebarInput({
  className,
  ...props
}: ComponentProps<typeof Input>) {
  return (
    <Input
      data-slot="sidebar-input"
      size="sm"
      className={cn('bg-sidebar-control-surface', className)}
      {...props}
    />
  );
});
