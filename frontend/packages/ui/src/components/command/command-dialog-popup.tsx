import { Dialog as CommandDialogPrimitive } from '@base-ui/react/dialog';
import { memo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { DIALOG_POPUP_CLASS } from '../dialog/dialog-popup-class';
import { CloseOpenPopups } from './close-open-popups';
import { CommandDialogBackdrop } from './command-dialog-backdrop';
import { CommandDialogPortal } from './command-dialog-portal';
import { CommandDialogViewport } from './command-dialog-viewport';

const canFocus = (el: HTMLElement | null): el is HTMLElement =>
  !!(el && el !== document.body && !el.closest(':disabled,[inert]')) &&
  el.checkVisibility({ visibilityProperty: true });

export const CommandDialogPopup = memo(function CommandDialogPopup({
  className,
  children,
  finalFocus,
  onBackdropPointerDown,
  ...props
}: CommandDialogPrimitive.Popup.Props & {
  onBackdropPointerDown?: React.PointerEventHandler<HTMLDivElement>;
}) {
  const popupRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const resolveFinalFocus = usePersistCallback(
    (
      closeType: Parameters<
        Exclude<
          CommandDialogPrimitive.Popup.Props['finalFocus'],
          boolean | null | undefined | React.RefObject<HTMLElement | null>
        >
      >[0],
    ) => {
      const next = typeof finalFocus === 'function' ? finalFocus(closeType) : (finalFocus ?? true);
      if (next === false || next === undefined) {
        return false;
      }
      const active = document.activeElement;
      if (
        next === true &&
        typeof finalFocus !== 'function' &&
        active &&
        active !== document.body &&
        !popupRef.current?.contains(active)
      ) {
        return false;
      }
      const target =
        next === true || next === null ? null : 'current' in next ? next.current : next;
      if (canFocus(target)) {
        return target;
      }
      const trigger = triggerRef.current;
      return canFocus(trigger) ? trigger : (target ?? true);
    },
  );
  const resolveInitialFocus = usePersistCallback(
    () =>
      popupRef.current?.querySelector<HTMLInputElement>(
        'input:not(:disabled):not([aria-hidden="true"])',
      ) ?? true,
  );
  return (
    <CommandDialogPortal>
      <CloseOpenPopups triggerRef={triggerRef} />
      <CommandDialogBackdrop onPointerDown={onBackdropPointerDown} />
      <CommandDialogViewport>
        <CommandDialogPrimitive.Popup
          initialFocus={resolveInitialFocus}
          finalFocus={resolveFinalFocus}
          ref={popupRef}
          className={cn(
            DIALOG_POPUP_CLASS,
            'pointer-events-auto max-h-105 max-w-xl text-foreground data-ending-style:pointer-events-none',
            className,
          )}
          data-slot="command-dialog-popup"
          {...props}
        >
          {children}
        </CommandDialogPrimitive.Popup>
      </CommandDialogViewport>
    </CommandDialogPortal>
  );
});
