import { useTranslator } from '@batonai/ui';
import { Button, StandalonePage, StandalonePageHeader } from '@batonai/ui/components';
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
    <StandalonePage>
      <div className="flex flex-col items-start break-words" role="alert">
        <StandalonePageHeader
          context={t('startupTask', { job })}
          title={t('startupFailedTitle')}
          description={t('startupDevtoolsHint')}
        />
        <p className="mt-4 w-full rounded-lg border border-error/32 bg-error-surface px-3 py-2 font-mono text-xs text-error-foreground">
          {message}
        </p>
        <div className="mt-6">
          <Button size="sm" onClick={onRetry}>
            {t('retry')}
          </Button>
        </div>
      </div>
    </StandalonePage>
  );
});
