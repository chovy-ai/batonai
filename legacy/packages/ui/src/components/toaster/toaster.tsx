import { memo, useMemo } from 'react';
import { type ToasterProps as SonnerProps, Toaster as SonnerToaster } from 'sonner';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';

type ToasterProps = Pick<SonnerProps, 'position' | 'duration' | 'visibleToasts' | 'id'>;

export const Toaster = memo(function Toaster({
  position = 'bottom-right',
  ...props
}: ToasterProps) {
  const t = useTranslator(uiMessages);
  const toastOptions = useMemo(() => ({ closeButtonAriaLabel: t('toasterClose') }), [t]);
  return (
    <SonnerToaster
      {...props}
      position={position}
      closeButton
      richColors
      containerAriaLabel={t('toasterContainer')}
      toastOptions={toastOptions}
      className="baton-toaster"
    />
  );
});
