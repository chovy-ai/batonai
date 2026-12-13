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
      unstyled
      className={cn(
        '[&_[data-slot=input]]:h-auto [&_[data-slot=input]]:p-0 [&_[data-slot=input]]:font-medium [&_[data-slot=input]]:text-sidebar-foreground [&_[data-slot=input]]:text-sm [&_[data-slot=input]]:leading-normal [&_[data-slot=input]]:placeholder:text-sidebar-muted-foreground',
        className,
      )}
      {...props}
    />
  );
});
