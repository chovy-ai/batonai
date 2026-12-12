import { memo, type RefObject, useEffect, useLayoutEffect } from 'react';
import { closeOpenPopups } from '../overlay-support/close-open-popups';

const POPUP =
  '[data-open]:is([data-slot="menu-popup"],[data-slot="select-popup"],[data-slot="popover-popup"],[data-slot="combobox-popup"])';

export const CloseOpenPopups = memo(function CloseOpenPopups({
  triggerRef,
}: {
  triggerRef: RefObject<HTMLElement | null>;
}) {
  useLayoutEffect(() => {
    const byId = (el: Element) => document.getElementById(el.getAttribute('aria-controls') ?? '');
    const open = [...document.querySelectorAll<HTMLElement>('[data-popup-open][aria-controls]')];
    triggerRef.current = open.find((el) => !el.closest(POPUP) && byId(el)?.closest(POPUP)) ?? null;
  }, [triggerRef]);
  useEffect(closeOpenPopups, []);
  return null;
});
