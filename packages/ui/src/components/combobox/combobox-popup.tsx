import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';
import { memo, use } from 'react';
import { cn } from '../../lib/cn';
import { OpenPopupRegistration } from '../overlay-support/open-popup-registration';
import { usePortalContainer } from '../overlay-support/use-portal-container';
import { ComboboxContext } from './combobox-context';

export const ComboboxPopup = memo(function ComboboxPopup({
  className,
  children,
  side = 'bottom',
  sideOffset = 4,
  alignOffset,
  align = 'start',
  collisionAvoidance,
  anchor: anchorProp,
  ...props
}: ComboboxPrimitive.Popup.Props & {
  align?: ComboboxPrimitive.Positioner.Props['align'];
  sideOffset?: ComboboxPrimitive.Positioner.Props['sideOffset'];
  alignOffset?: ComboboxPrimitive.Positioner.Props['alignOffset'];
  side?: ComboboxPrimitive.Positioner.Props['side'];
  anchor?: ComboboxPrimitive.Positioner.Props['anchor'];
  collisionAvoidance?: ComboboxPrimitive.Positioner.Props['collisionAvoidance'];
}) {
  const { chipsRef, multiple } = use(ComboboxContext);
  const anchor = anchorProp ?? (multiple ? chipsRef : undefined);

  return (
    <ComboboxPrimitive.Portal container={usePortalContainer()}>
      <OpenPopupRegistration />
      <ComboboxPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        collisionAvoidance={collisionAvoidance}
        className="z-[130] select-none data-anchor-hidden:pointer-events-none data-anchor-hidden:opacity-0"
        data-slot="combobox-positioner"
        side={side}
        sideOffset={sideOffset}
      >
        <span
          className={cn(
            'dropdown-glass relative flex max-h-full min-w-(--anchor-width) max-w-(--available-width) origin-(--transform-origin) rounded-lg shadow-[0_16px_40px_-18px_rgb(0_0_0/55%)] transition-[scale,opacity] dark:shadow-[0_18px_44px_-18px_rgb(0_0_0/80%)]',
            className,
          )}
        >
          <ComboboxPrimitive.Popup
            // Electron drag hit-testing ignores z-index; items over a drag region would swallow clicks.
            className="flex min-w-0 max-h-[min(var(--available-height),23rem)] flex-1 flex-col overflow-hidden text-foreground [-webkit-app-region:no-drag]"
            data-slot="combobox-popup"
            {...props}
          >
            {children}
          </ComboboxPrimitive.Popup>
        </span>
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
});
