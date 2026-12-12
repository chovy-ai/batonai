import { type KeyboardEvent, memo, type PointerEvent, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';

export const minInspectorWidth = 260;
export const maxInspectorWidth = 420;
export const defaultInspectorPanelWidth = 300;
const keyboardResizeStep = 16;

export function clampInspectorWidth(width: number): number {
  return Math.min(maxInspectorWidth, Math.max(minInspectorWidth, Math.round(width)));
}

interface InspectorResizeHandleProps {
  width: number;
  inline?: boolean;
  label: string;
  onWidthChange: (width: number) => void;
}

export const InspectorResizeHandle = memo(function InspectorResizeHandle({
  width,
  inline = false,
  label,
  onWidthChange,
}: InspectorResizeHandleProps) {
  const [dragging, setDragging] = useState(false);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanupDragRef.current?.(), []);

  const handlePointerDown = usePersistCallback((event: PointerEvent<HTMLHRElement>) => {
    event.preventDefault();
    cleanupDragRef.current?.();
    const startX = event.clientX;
    const startWidth = width;
    setDragging(true);

    const onMove = (moveEvent: globalThis.PointerEvent) => {
      onWidthChange(clampInspectorWidth(startWidth + (startX - moveEvent.clientX)));
    };
    const cleanup = () => {
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      cleanupDragRef.current = null;
    };

    cleanupDragRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLHRElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      onWidthChange(clampInspectorWidth(width + keyboardResizeStep));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      onWidthChange(clampInspectorWidth(width - keyboardResizeStep));
    } else if (event.key === 'Home') {
      event.preventDefault();
      onWidthChange(minInspectorWidth);
    } else if (event.key === 'End') {
      event.preventDefault();
      onWidthChange(maxInspectorWidth);
    }
  });

  return (
    <hr
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={minInspectorWidth}
      aria-valuemax={maxInspectorWidth}
      aria-valuenow={width}
      data-slot="inspector-resize-handle"
      data-dragging={dragging || undefined}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      className={cn(
        "group relative m-0 flex h-auto w-0 shrink-0 cursor-col-resize items-center justify-center border-0 before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-divider outline-none after:absolute after:inset-y-0 after:-left-1.5 after:w-3 after:content-[''] hover:before:bg-muted-foreground focus-visible:before:bg-ring focus-visible:ring-2 focus-visible:ring-ring data-[dragging=true]:before:bg-foreground",
        inline && 'w-px',
      )}
    />
  );
});
