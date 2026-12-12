import { type ComponentProps, memo, type PointerEvent } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { useResizeDrag } from '../../hooks/use-resize-drag';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { useSidebar } from './sidebar-context';

export interface SidebarRailProps extends ComponentProps<'button'> {
  readonly side?: 'left' | 'right';
}

export const SidebarRail = memo(function SidebarRail({
  side = 'left',
  className,
  ...props
}: SidebarRailProps) {
  const { width, minWidth, maxWidth, setWidth, open } = useSidebar();
  const t = useTranslator(uiMessages);

  const startResize = usePersistCallback((_event: PointerEvent<HTMLButtonElement>) => ({
    width,
    edge: side === 'left' ? ('right' as const) : ('left' as const),
    bounds: { min: minWidth, max: maxWidth },
    resize: (clamped: number) => {
      setWidth(clamped);
      return clamped;
    },
    finish: (finalWidth: number) => {
      setWidth(finalWidth);
    },
  }));

  const drag = useResizeDrag(startResize);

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
      className={cn(
        'absolute inset-y-0 z-20 w-2 cursor-col-resize bg-transparent transition-colors hover:bg-primary/20 focus-visible:outline-2 focus-visible:outline-ring',
        side === 'left' ? '-right-1' : '-left-1',
        className,
      )}
      {...props}
    />
  );
});
