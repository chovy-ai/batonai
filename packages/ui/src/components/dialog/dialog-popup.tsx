import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { useRender } from '@base-ui/react/use-render';
import { type CSSProperties, memo, useMemo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { X } from '../../icons';
import { cn } from '../../lib/cn';
import { useNativeTitlebarHeight } from '../../lib/window-controls-overlay';
import { Button, type ButtonSize } from '../button/button';
import { DialogBackdrop } from './dialog-backdrop';
import { DIALOG_MEDIA_POPUP_CLASS } from './dialog-media-popup-class';
import { DIALOG_MOBILE_SHEET_CLASS } from './dialog-mobile-sheet-class';
import { DIALOG_POPUP_CLASS } from './dialog-popup-class';
import { DialogPortal } from './dialog-portal';
import { DialogViewport } from './dialog-viewport';
import { renderRetainedPopup } from './render-retained-popup';
import { useDialogActionInitialFocus } from './use-dialog-action-initial-focus';

export const DialogPopup = memo(function DialogPopup({
  className,
  children,
  showCloseButton = true,
  closeButtonSize = 'icon',
  bottomStickOnMobile = true,
  variant = 'default',
  mediaControlsPlacement = 'outside',
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean;
  closeButtonSize?: ButtonSize;
  bottomStickOnMobile?: boolean;
  variant?: 'default' | 'media';
  mediaControlsPlacement?: 'inside' | 'outside';
}) {
  const t = useTranslator(uiMessages);
  const { popupRef, initialFocus } = useDialogActionInitialFocus();
  const popup = useRender({
    ref: popupRef,
    render: (
      <DialogPrimitive.Popup
        className={cn(
          variant === 'media' ? DIALOG_MEDIA_POPUP_CLASS : DIALOG_POPUP_CLASS,
          'row-start-2 text-popover-foreground',
          variant === 'default' && 'max-h-full max-w-lg',
          bottomStickOnMobile && DIALOG_MOBILE_SHEET_CLASS,
          className,
        )}
        data-slot="dialog-popup"
        initialFocus={initialFocus}
        render={renderRetainedPopup}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            aria-label={t('close')}
            className="absolute end-2 top-2"
            render={<Button size={closeButtonSize} variant="ghost" />}
          >
            <X />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    ),
  });
  const nativeTitlebarHeight = useNativeTitlebarHeight();
  const viewportStyle = useMemo(
    () =>
      variant === 'media'
        ? ({ '--media-dialog-titlebar-height': `${nativeTitlebarHeight}px` } as CSSProperties)
        : undefined,
    [variant, nativeTitlebarHeight],
  );
  return (
    <DialogPortal>
      <DialogBackdrop className={variant === 'media' ? 'z-[60]' : undefined} variant={variant} />
      <DialogViewport
        className={cn(
          bottomStickOnMobile && 'max-sm:grid-rows-[1fr_auto] max-sm:p-0 max-sm:pt-12',
          variant === 'media' &&
            'z-[60] grid-rows-1 place-items-center px-4 max-[8rem]:px-0 pb-6 pt-[calc(var(--media-dialog-titlebar-height,0px)+1.5rem)] [-webkit-app-region:no-drag]',
          variant === 'media' &&
            mediaControlsPlacement === 'inside' &&
            'pt-[min(calc(var(--media-dialog-titlebar-height,0px)+1.5rem),50dvh)]',
        )}
        style={viewportStyle}
      >
        {popup}
      </DialogViewport>
    </DialogPortal>
  );
});
