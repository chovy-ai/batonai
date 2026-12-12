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
    setOpen,
    collapseOnResize,
    sidebarRef,
    innerRef,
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
    applyLiveWidth(width, true);
    return {
      width,
      edge: side === 'left' ? ('right' as const) : ('left' as const),
      bounds: { min: minWidth, max: maxWidth },
      resize: (clamped: number, rawWidth: number) => {
        const shouldCollapse = collapseOnResize && rawWidth < minWidth * COLLAPSE_RATIO;
        collapsePendingRef.current = shouldCollapse;
        applyLiveWidth(shouldCollapse ? 0 : clamped, true);
        return clamped;
      },
      cleanup: (committed: boolean) => {
        if (!committed) {
          collapsePendingRef.current = false;
          applyLiveWidth(null, false);
        } else if (sidebarRef.current) {
          sidebarRef.current.style.transitionDuration = '';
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

  if (!open) {
    return null;
  }

  return (
    <button
      ref={drag.ref}
      type="button"
      data-slot="sidebar-rail"
      aria-label={t('sidebarResize')}
      onPointerDown={drag.onPointerDown}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onPointerCancel={drag.onPointerCancel}
      onLostPointerCapture={drag.onLostPointerCapture}
      onDoubleClick={handleDoubleClick}
      className={cn(
        'absolute inset-y-0 z-20 w-2 cursor-col-resize bg-transparent transition-colors hover:bg-primary/20 focus-visible:outline-2 focus-visible:outline-ring',
        side === 'left' ? '-right-1' : '-left-1',
        className,
      )}
      {...props}
    />
  );
});
