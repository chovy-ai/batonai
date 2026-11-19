import { memo } from 'react';
import { type ToasterProps as SonnerProps, Toaster as SonnerToaster } from 'sonner';

type ToasterProps = Pick<SonnerProps, 'position' | 'duration' | 'visibleToasts' | 'id'>;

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
      className="baton-toaster"
    />
  );
});
