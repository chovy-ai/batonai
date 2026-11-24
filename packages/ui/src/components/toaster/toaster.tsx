import { memo } from 'react';
import { type ToasterProps as SonnerProps, Toaster as SonnerToaster } from 'sonner';

type ToasterProps = Pick<SonnerProps, 'position' | 'duration' | 'visibleToasts' | 'id'>;

const toastOptions = { closeButtonAriaLabel: '关闭通知' };

export const Toaster = memo(function Toaster({
  position = 'bottom-right',
  ...props
}: ToasterProps) {
  return (
    <SonnerToaster
      {...props}
      position={position}
      closeButton
      richColors
      containerAriaLabel="操作通知"
      toastOptions={toastOptions}
      className="baton-toaster"
    />
  );
});
