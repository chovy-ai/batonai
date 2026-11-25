import { useTranslator } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { memo } from 'react';
import { desktopMessages } from '../desktop-i18n';

interface StartupErrorProps {
  readonly job: string;
  readonly message: string;
  readonly onRetry: () => void;
}

export const StartupError = memo(function StartupError({
  job,
  message,
  onRetry,
}: StartupErrorProps) {
  const t = useTranslator(desktopMessages);
  return (
    <section className="flex flex-col items-start gap-3 break-words" role="alert">
      <h1 className="text-title font-semibold">{t('startupFailedTitle')}</h1>
      <p className="text-sm">{t('startupTask', { job })}</p>
      <p className="text-sm text-destructive">{message}</p>
      <p className="text-sm text-muted-foreground">{t('startupDevtoolsHint')}</p>
      <Button onClick={onRetry}>{t('retry')}</Button>
    </section>
  );
});
