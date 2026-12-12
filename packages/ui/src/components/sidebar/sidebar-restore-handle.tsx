import { type ComponentProps, memo, type PointerEvent, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { useResizeDrag } from '../../hooks/use-resize-drag';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { useSidebar } from './sidebar-context';

const RESTORE_THRESHOLD_PX = 48;

export interface SidebarRestoreHandleProps extends ComponentProps<'button'> {
  readonly side?: 'left' | 'right';
}

export const SidebarRestoreHandle = memo(function SidebarRestoreHandle({
  side = 'left',
  className,
  ...props
}: SidebarRestoreHandleProps) {
  const { open, isMobile, setOpen, minWidth, maxWidth, setWidth, sidebarRef, innerRef } =
    useSidebar();
  const t = useTranslator(uiMessages);
  const reachedThresholdRef = useRef(false);
  const didDragRef = useRef(false);

  const startResize = usePersistCallback((_event: PointerEvent<HTMLButtonElement>) => {
    reachedThresholdRef.current = false;
    didDragRef.current = false;
    return {
      width: 0,
      edge: side === 'left' ? ('right' as const) : ('left' as const),
      bounds: { min: 0, max: maxWidth },
      resize: (clamped: number, rawWidth: number) => {
        const shouldOpen = rawWidth >= RESTORE_THRESHOLD_PX;
        reachedThresholdRef.current = shouldOpen;
        const previewWidth = shouldOpen ? Math.max(minWidth, clamped) : 0;
        if (sidebarRef.current) {
          sidebarRef.current.style.transitionDuration = '0ms';
          sidebarRef.current.style.width = `${previewWidth}px`;
        }
        if (innerRef.current && previewWidth > 0) {
          innerRef.current.style.width = `${previewWidth}px`;
        }
        return previewWidth;
      },
      cleanup: (committed: boolean) => {
        if (sidebarRef.current) {
          sidebarRef.current.style.transitionDuration = '';
          if (!committed || !reachedThresholdRef.current) {
            sidebarRef.current.style.width = '0px';
          }
        }
      },
      finish: (finalWidth: number, moved: boolean) => {
        if (moved) {
          didDragRef.current = true;
        }
        if (!reachedThresholdRef.current) {
          return;
        }
        reachedThresholdRef.current = false;
        setOpen(true);
        if (finalWidth >= minWidth) {
          setWidth(finalWidth);
        }
      },
    };
  });

  const drag = useResizeDrag(startResize);

  const handleClick = usePersistCallback(() => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    setOpen(true);
  });

  if (open || isMobile) {
    return null;
  }

  return (
    <button
      ref={drag.ref}
      type="button"
      data-slot="sidebar-restore-handle"
      aria-label={t('sidebarShow')}
      onClick={handleClick}
      onPointerDown={drag.onPointerDown}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onPointerCancel={drag.onPointerCancel}
      onLostPointerCapture={drag.onLostPointerCapture}
      className={cn(
        'group fixed inset-y-0 z-30 flex w-2.5 cursor-col-resize items-center justify-center bg-transparent focus-visible:outline-2 focus-visible:outline-ring',
        side === 'left' ? 'left-0' : 'right-0',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className="h-14 w-1 rounded-full bg-primary/0 transition-colors group-hover:bg-primary/40 group-focus-visible:bg-primary/50"
      />
    </button>
  );
});
