import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { memo, use, useMemo } from 'react';
import { cn } from '../../lib/cn';
import { useNativeTitlebarHeight } from '../../lib/window-controls-overlay';
import { TooltipScrollContext } from './tooltip-scroll-context';

const COLLISION_PADDING = 5;

export const TooltipPositioner = memo(function TooltipPositioner({
  instantPosition = false,
  ...props
}: TooltipPrimitive.Positioner.Props & { instantPosition?: boolean }) {
  const titlebarHeight = useNativeTitlebarHeight();
  const holdPositionOnExit = use(TooltipScrollContext)?.holdPositionOnExit;
  const collisionPadding = useMemo(
    () => ({
      top: COLLISION_PADDING + titlebarHeight,
      right: COLLISION_PADDING,
      bottom: COLLISION_PADDING,
      left: COLLISION_PADDING,
    }),
    [titlebarHeight],
  );
  return (
    <TooltipPrimitive.Positioner
      className={cn(
        'pointer-events-none z-[140] max-w-(--available-width) transition-[top,left,right,bottom,transform] data-instant:transition-none motion-reduce:transition-none',
        holdPositionOnExit && 'data-closed:delay-(--default-transition-duration)',
        instantPosition && 'transition-none',
      )}
      collisionPadding={collisionPadding}
      data-slot="tooltip-positioner"
      {...props}
    />
  );
});
