import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';

export const SheetViewport = memo(function SheetViewport({
  className,
  side,
  variant = 'default',
  ...props
}: SheetPrimitive.Viewport.Props & {
  side?: 'right' | 'left' | 'top' | 'bottom';
  variant?: 'default' | 'inset';
}) {
  return (
    <SheetPrimitive.Viewport
      className={cn(
        'fixed inset-0 z-(--baton-z-sheet) grid [-webkit-app-region:no-drag]',
        side === 'bottom' && 'grid grid-rows-[1fr_auto] pt-12',
        side === 'top' && 'grid grid-rows-[auto_1fr] pb-12',
        side === 'left' && 'flex justify-start',
        side === 'right' && 'flex justify-end',
        variant === 'inset' && 'sm:p-4',
        className,
      )}
      data-slot="sheet-viewport"
      {...props}
    />
  );
});
