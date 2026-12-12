import { type KeyboardEvent, memo } from 'react';
import type { PanelResizeHandlers } from '../../hooks/use-panel-inline-size';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';

const KEYBOARD_RESIZE_STEP = 24;

export interface RightPanelResizeHandleProps {
  readonly handlers: PanelResizeHandlers;
  readonly label: string;
  readonly valueNow: number;
  readonly valueMin: number;
  readonly valueMax: number;
  readonly onStepWidth?: (nextWidth: number) => void;
  readonly className?: string;
}

export const RightPanelResizeHandle = memo(function RightPanelResizeHandle({
  handlers,
  label,
  valueNow,
  valueMin,
  valueMax,
  onStepWidth,
  className,
}: RightPanelResizeHandleProps) {
  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLHRElement>) => {
    if (!onStepWidth) {
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onStepWidth(Math.min(valueMax, valueNow + KEYBOARD_RESIZE_STEP));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      onStepWidth(Math.max(valueMin, valueNow - KEYBOARD_RESIZE_STEP));
    }
  });

  return (
    <hr
      aria-label={label}
      aria-orientation="vertical"
      aria-valuenow={valueNow}
      aria-valuemin={valueMin}
      aria-valuemax={valueMax}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={cn(
        'group absolute inset-y-0 left-0 z-40 m-0 h-full w-1 cursor-col-resize touch-none select-none border-0 bg-transparent outline-none [-webkit-app-region:no-drag] any-pointer-coarse:w-2 after:pointer-events-none after:absolute after:inset-y-0 after:left-0 after:w-px after:-translate-x-1/2 after:bg-transparent after:transition-colors after:duration-150 hover:after:bg-border focus-visible:after:bg-primary/60 active:after:bg-primary/60',
        className,
      )}
      {...handlers}
    />
  );
});
