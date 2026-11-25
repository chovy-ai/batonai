import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { CopyButton, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IDaemonStatusService } from '../daemon-status/daemon-status.interface';
import { DaemonStatusDetails } from './daemon-status-details';
import { daemonStatusMessages } from './i18n';

export const DaemonStatusBody = observer(function DaemonStatusBody() {
  const t = useTranslator(daemonStatusMessages);
  const { status, info, error } = useService(IDaemonStatusService).model;
  if (status === 'disconnected') {
    return (
      <p
        className="flex items-center gap-2 px-4 py-3 text-label text-muted-foreground"
        role="status"
      >
        <Spinner />
        {t('reconnecting')}
      </p>
    );
  }
  if (error) {
    return (
      <div className="flex items-start justify-between gap-2 px-4 py-3">
        <p className="min-w-0 break-words text-sm text-destructive" role="alert">
          {t('connectFailed', { message: error.message })}
        </p>
        {error.diagnostic && (
          <CopyButton
            size="icon-xs"
            value={error.diagnostic}
            label={t('copyDiagnostic')}
            errorLabel={t('copyFailed')}
          />
        )}
      </div>
    );
  }
  if (!info) {
    return (
      <p
        className="flex items-center gap-2 px-4 py-3 text-label text-muted-foreground"
        role="status"
      >
        <Spinner />
        {t('connecting')}
      </p>
    );
  }
  return <DaemonStatusDetails />;
});
