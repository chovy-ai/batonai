import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SidebarInset = memo(function SidebarInset({
  className,
  ...props
}: ComponentProps<'main'>) {
  return (
    <main
      data-slot="sidebar-inset"
      className={cn(
        'surface-grain relative flex min-h-0 w-full min-w-0 flex-1 flex-col bg-background',
        className,
      )}
      {...props}
    />
  );
});
