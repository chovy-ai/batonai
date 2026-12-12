import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { OpenPopupRegistration } from '../overlay-support/open-popup-registration';
import { renderClosingPositioner } from '../overlay-support/render-closing-positioner';
import { usePortalContainer } from '../overlay-support/use-portal-container';

export const MenuPopup = memo(function MenuPopup({
  children,
  className,
  sideOffset = 4,
  align = 'center',
  alignOffset,
  side = 'bottom',
  collisionAvoidance,
  anchor,
  keepMounted = false,
  width = 'default',
  ...props
}: MenuPrimitive.Popup.Props & {
  align?: MenuPrimitive.Positioner.Props['align'];
  sideOffset?: MenuPrimitive.Positioner.Props['sideOffset'];
  alignOffset?: MenuPrimitive.Positioner.Props['alignOffset'];
  side?: MenuPrimitive.Positioner.Props['side'];
  collisionAvoidance?: MenuPrimitive.Positioner.Props['collisionAvoidance'];
  anchor?: MenuPrimitive.Positioner.Props['anchor'];
  keepMounted?: boolean;
  width?: 'default' | 'content';
}) {
  return (
    <MenuPrimitive.Portal container={usePortalContainer()} keepMounted={keepMounted}>
      {/* A kept-mounted portal stays mounted while closed, so it cannot tell when it is open. */}
      {keepMounted ? null : <OpenPopupRegistration />}
      <MenuPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        collisionAvoidance={collisionAvoidance}
        className="z-[130] data-anchor-hidden:pointer-events-none data-anchor-hidden:opacity-0"
        data-slot="menu-positioner"
        render={renderClosingPositioner}
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          className={cn(
            'dropdown-glass relative flex origin-(--transform-origin) rounded-lg shadow-[0_16px_40px_-18px_rgb(0_0_0/55%)] outline-none focus:outline-none dark:shadow-[0_18px_44px_-18px_rgb(0_0_0/80%)]',
            // Electron drag hit-testing ignores z-index; opt portaled menus out to keep overlapping rows
            // hoverable.
            '[-webkit-app-region:no-drag]',
            'max-w-[calc(100vw-2rem)]',
            width === 'content' ? 'w-max min-w-0' : 'min-w-[min(10rem,calc(100vw-2rem))]',
            className,
          )}
          data-slot="menu-popup"
          {...props}
        >
          <div className="max-h-(--available-height) w-full overflow-y-auto p-1">{children}</div>
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
});
