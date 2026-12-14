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

function applyRestorePreview(
  sidebar: HTMLElement | null,
  inner: HTMLDivElement | null,
  previewWidth: number,
): void {
  if (sidebar) {
    sidebar.style.transitionDuration = '0ms';
    sidebar.style.width = `${previewWidth}px`;
  }
  if (inner && previewWidth > 0) {
    inner.style.width = `${previewWidth}px`;
  }
}

function setDragState(
  wrapper: HTMLDivElement | null,
  value: 'collapsed' | 'expanded' | null,
): void {
  if (!wrapper) {
    return;
  }
  if (value === null) {
    delete wrapper.dataset.sidebarDragState;
  } else {
    wrapper.dataset.sidebarDragState = value;
  }
}

export const SidebarRestoreHandle = memo(function SidebarRestoreHandle({
  side = 'left',
  className,
  ...props
}: SidebarRestoreHandleProps) {
  const {
    open,
    isMobile,
    setOpen,
    minWidth,
    maxWidth,
    setWidth,
    sidebarRef,
    innerRef,
    wrapperRef,
  } = useSidebar();
  const t = useTranslator(uiMessages);
  const reachedThresholdRef = useRef(false);
  const didDragRef = useRef(false);

  const startResize = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== 'mouse') {
      return null;
    }
    reachedThresholdRef.current = false;
    didDragRef.current = false;
    setDragState(wrapperRef.current, 'collapsed');
    return {
      width: 0,
      edge: side === 'left' ? ('right' as const) : ('left' as const),
      bounds: { min: 0, max: maxWidth },
      cancelOnInterrupt: true,
      resize: (clamped: number, rawWidth: number) => {
        const shouldOpen = rawWidth >= RESTORE_THRESHOLD_PX;
        if (shouldOpen !== reachedThresholdRef.current) {
          reachedThresholdRef.current = shouldOpen;
          setDragState(wrapperRef.current, shouldOpen ? 'expanded' : 'collapsed');
        }
        const previewWidth = shouldOpen ? Math.max(minWidth, clamped) : 0;
        applyRestorePreview(sidebarRef.current, innerRef.current, previewWidth);
        return previewWidth;
      },
      cleanup: (committed: boolean) => {
        setDragState(wrapperRef.current, null);
        if (sidebarRef.current) {
          sidebarRef.current.style.transitionDuration = '';
          if (!committed || !reachedThresholdRef.current) {
            sidebarRef.current.style.width = '0px';
          }
        }
      },
      finish: (finalWidth: number, moved: boolean) => {
        didDragRef.current = moved;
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
      tabIndex={-1}
      data-slot="sidebar-restore-handle"
      aria-label={t('sidebarShow')}
      onClick={handleClick}
      onPointerDown={drag.onPointerDown}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onPointerCancel={drag.onPointerCancel}
      onLostPointerCapture={drag.onLostPointerCapture}
      className={cn(
        'absolute top-1/2 z-40 h-16 w-4 -translate-y-1/2 touch-none bg-transparent opacity-0 transition-opacity [-webkit-app-region:no-drag] hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring before:pointer-events-none before:absolute before:inset-y-0 before:w-2 before:rounded-md before:bg-sidebar-border',
        side === 'left'
          ? 'left-2 cursor-e-resize before:left-0'
          : 'right-2 cursor-w-resize before:right-0',
        className,
      )}
      {...props}
    />
  );
});
