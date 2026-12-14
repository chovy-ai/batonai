import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { memo } from 'react';
import { cn } from '../../lib/cn';
import { DIALOG_BACKDROP_CLASS } from './dialog-backdrop-class';
import { DIALOG_MEDIA_BACKDROP_CLASS } from './dialog-media-backdrop-class';

export const DialogBackdrop = memo(function DialogBackdrop({
  className,
  variant = 'default',
  ...props
}: DialogPrimitive.Backdrop.Props & { variant?: 'default' | 'media' }) {
  return (
    <DialogPrimitive.Backdrop
      forceRender
      className={cn(
        variant === 'media' ? DIALOG_MEDIA_BACKDROP_CLASS : DIALOG_BACKDROP_CLASS,
        className,
      )}
      data-slot="dialog-backdrop"
      {...props}
    />
  );
});
