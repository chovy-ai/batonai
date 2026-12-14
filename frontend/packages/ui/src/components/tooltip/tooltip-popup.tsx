import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { usePortalContainer } from '../overlay-support/use-portal-container';
import { TooltipPath } from './tooltip-path';
import { TooltipPositioner } from './tooltip-positioner';

export type TooltipVariant = 'default' | 'glass' | 'code' | 'path';

export const TooltipPopup = memo(function TooltipPopup({
  className,
  align = 'center',
  sideOffset = 4,
  side = 'top',
  variant = 'default',
  anchor,
  instantPosition = false,
  children,
  ...props
}: TooltipPrimitive.Popup.Props & {
  align?: TooltipPrimitive.Positioner.Props['align'];
  side?: TooltipPrimitive.Positioner.Props['side'];
  sideOffset?: TooltipPrimitive.Positioner.Props['sideOffset'];
  variant?: TooltipVariant;
  anchor?: TooltipPrimitive.Positioner.Props['anchor'];
  /** Move to a new anchor at once rather than sliding from the previous one. */
  instantPosition?: boolean;
}) {
  return (
    <TooltipPrimitive.Portal container={usePortalContainer()}>
      <TooltipPositioner
        align={align}
        anchor={anchor}
        side={side}
        sideOffset={sideOffset}
        instantPosition={instantPosition}
      >
        <TooltipPrimitive.Popup
          className={cn(
            'relative flex origin-(--transform-origin) rounded-md text-popover-foreground text-xs transition-[scale,opacity] before:pointer-events-none before:absolute before:inset-0 before:rounded-(--baton-radius-md-inner) before:shadow-[0_1px_--theme(--color-black/4%)] data-ending-style:scale-98 data-starting-style:scale-98 data-ending-style:opacity-0 data-starting-style:opacity-0 data-instant:duration-0 dark:before:shadow-[0_-1px_--theme(--color-white/6%)]',
            variant === 'glass'
              ? 'dropdown-glass shadow-xl shadow-scrim/25 before:hidden'
              : 'border bg-popover not-dark:bg-clip-padding shadow-md/5',
            variant === 'code' || variant === 'path'
              ? 'wrap-anywhere text-left font-mono text-[11px] leading-relaxed'
              : 'max-w-80 wrap-anywhere whitespace-normal leading-snug',
            variant === 'code' && 'max-w-120',
            variant === 'path' &&
              'max-w-[min(30rem,var(--available-width))] data-open:pointer-events-auto',
            className,
          )}
          data-slot="tooltip-popup"
          {...props}
        >
          <div className="min-w-0 px-2 py-1" data-slot="tooltip-viewport">
            {variant === 'path' && typeof children === 'string' ? (
              <TooltipPath>{children}</TooltipPath>
            ) : (
              children
            )}
          </div>
        </TooltipPrimitive.Popup>
      </TooltipPositioner>
    </TooltipPrimitive.Portal>
  );
});
