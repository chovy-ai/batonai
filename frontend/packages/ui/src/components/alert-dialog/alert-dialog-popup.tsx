import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';
import { useRender } from '@base-ui/react/use-render';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { DIALOG_MOBILE_SHEET_CLASS } from '../dialog/dialog-mobile-sheet-class';
import { DIALOG_POPUP_CLASS } from '../dialog/dialog-popup-class';
import { renderRetainedPopup } from '../dialog/render-retained-popup';
import { useDialogActionInitialFocus } from '../dialog/use-dialog-action-initial-focus';
import { usePortalContainer } from '../overlay-support/use-portal-container';
import { AlertDialogBackdrop } from './alert-dialog-backdrop';
import { AlertDialogPortal } from './alert-dialog-portal';
import { AlertDialogViewport } from './alert-dialog-viewport';

export const AlertDialogPopup = memo(function AlertDialogPopup({
  className,
  bottomStickOnMobile = true,
  portalContainer,
  ...props
}: AlertDialogPrimitive.Popup.Props & {
  bottomStickOnMobile?: boolean;
  portalContainer?: AlertDialogPrimitive.Portal.Props['container'];
}) {
  const inheritedContainer = usePortalContainer();
  const { popupRef, initialFocus } = useDialogActionInitialFocus();
  const popup = useRender({
    ref: popupRef,
    render: (
      <AlertDialogPrimitive.Popup
        className={cn(
          DIALOG_POPUP_CLASS,
          'row-start-2 max-h-full max-w-lg text-popover-foreground',
          bottomStickOnMobile && DIALOG_MOBILE_SHEET_CLASS,
          className,
        )}
        data-slot="alert-dialog-popup"
        initialFocus={initialFocus}
        render={renderRetainedPopup}
        {...props}
      />
    ),
  });
  return (
    <AlertDialogPortal container={portalContainer ?? inheritedContainer}>
      <AlertDialogBackdrop />
      <AlertDialogViewport
        className={cn(bottomStickOnMobile && 'max-sm:grid-rows-[1fr_auto] max-sm:p-0 max-sm:pt-12')}
      >
        {popup}
      </AlertDialogViewport>
    </AlertDialogPortal>
  );
});
