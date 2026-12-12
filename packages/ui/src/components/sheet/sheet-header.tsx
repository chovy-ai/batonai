import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';

export const SheetHeader = memo(function SheetHeader({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2 p-6 in-[[data-slot=sheet-popup]:has([data-slot=sheet-panel])]:pb-3 max-sm:pb-4',
        className,
      )}
      data-slot="sheet-header"
      {...props}
    />
  );
});
