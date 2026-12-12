import { type ComponentProps, type MouseEvent, memo, type PointerEvent, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { useResizeDrag } from '../../hooks/use-resize-drag';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { useSidebar } from './sidebar-context';

const COLLAPSE_RATIO = 0.25;

export interface SidebarRailProps extends ComponentProps<'button'> {
  readonly side?: 'left' | 'right';
}

export const SidebarRail = memo(function SidebarRail({
  side = 'left',
  className,
  onDoubleClick,
  ...props
}: SidebarRailProps) {
  const {
    width,
    minWidth,
    maxWidth,
    setWidth,
    resetWidth,
    open,
    isMobile,
    setOpen,
    collapseOnResize,
    sidebarRef,
    innerRef,
    wrapperRef,
  } = useSidebar();
  const t = useTranslator(uiMessages);
  const collapsePendingRef = useRef(false);

  const applyLiveWidth = usePersistCallback(
    (nextWidth: number | null, disableTransition: boolean) => {
      const aside = sidebarRef.current;
      const inner = innerRef.current;
      if (aside) {
        aside.style.transitionDuration = disableTransition ? '0ms' : '';
        aside.style.width = nextWidth === null ? '' : `${nextWidth}px`;
        aside.style.overflow = nextWidth === 0 ? 'hidden' : '';
      }
      if (inner && nextWidth !== null && nextWidth > 0) {
        inner.style.width = `${nextWidth}px`;
      } else if (inner && nextWidth === null) {
        inner.style.width = `${width}px`;
      }
    },
  );

  const startResize = usePersistCallback((_event: PointerEvent<HTMLButtonElement>) => {
    collapsePendingRef.current = false;
    if (collapseOnResize && wrapperRef.current) {
      wrapperRef.current.dataset.sidebarDragState = 'expanded';
    }
    applyLiveWidth(width, true);
    return {
      width,
      edge: side === 'left' ? ('right' as const) : ('left' as const),
      bounds: { min: minWidth, max: maxWidth },
      cancelOnInterrupt: collapseOnResize,
      resize: (clamped: number, rawWidth: number) => {
        const shouldCollapse = collapseOnResize && rawWidth < minWidth * COLLAPSE_RATIO;
        if (shouldCollapse !== collapsePendingRef.current) {
          collapsePendingRef.current = shouldCollapse;
          if (collapseOnResize && wrapperRef.current) {
            wrapperRef.current.dataset.sidebarDragState = shouldCollapse ? 'collapsed' : 'expanded';
          }
        }
        applyLiveWidth(shouldCollapse ? 0 : clamped, true);
        return clamped;
      },
      cleanup: (committed: boolean) => {
        if (wrapperRef.current) {
          delete wrapperRef.current.dataset.sidebarDragState;
        }
        if (!committed) {
          collapsePendingRef.current = false;
          applyLiveWidth(null, false);
        } else if (sidebarRef.current) {
          sidebarRef.current.style.transitionDuration = '';
          sidebarRef.current.style.overflow = '';
        }
      },
      finish: (finalWidth: number, moved: boolean) => {
        if (collapsePendingRef.current) {
          collapsePendingRef.current = false;
          setOpen(false);
          return;
        }
        if (moved) {
          setWidth(finalWidth);
        }
      },
    };
  });

  const drag = useResizeDrag(startResize);

  const handleDoubleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    onDoubleClick?.(event);
    resetWidth();
  });

  if (!open || isMobile) {
    return null;
  }

  return (
    <button
      ref={drag.ref}
      type="button"
      tabIndex={-1}
      data-sidebar="rail"
      data-slot="sidebar-rail"
      aria-label={t('sidebarResize')}
      onPointerDown={drag.onPointerDown}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onPointerCancel={drag.onPointerCancel}
      onLostPointerCapture={drag.onLostPointerCapture}
      onDoubleClick={handleDoubleClick}
      className={cn(
        'absolute inset-y-0 z-20 hidden w-4 touch-none cursor-col-resize bg-transparent outline-none [-webkit-app-region:no-drag] after:pointer-events-none after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-transparent after:transition-colors hover:after:bg-sidebar-border focus-visible:after:bg-ring sm:flex',
        side === 'left' ? '-right-2' : '-left-2',
        className,
      )}
      {...props}
    />
  );
});
