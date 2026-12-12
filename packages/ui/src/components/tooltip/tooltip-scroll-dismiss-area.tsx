import { type ComponentProps, memo, useMemo, useState } from 'react';
import { TooltipScrollContext } from './tooltip-scroll-context';
import { createTooltipHoverTracker } from './tooltip-shared';

export const TooltipScrollDismissArea = memo(function TooltipScrollDismissArea({
  holdPositionOnExit = false,
  onScrollCapture,
  ...props
}: ComponentProps<'div'> & { holdPositionOnExit?: boolean }) {
  const [tracker] = useState(createTooltipHoverTracker);
  const contextValue = useMemo(
    () => ({ tracker, holdPositionOnExit }),
    [tracker, holdPositionOnExit],
  );
  return (
    <TooltipScrollContext value={contextValue}>
      <div
        {...props}
        onScrollCapture={(event) => {
          onScrollCapture?.(event);
          tracker.dismissUnfocused();
        }}
      />
    </TooltipScrollContext>
  );
});
