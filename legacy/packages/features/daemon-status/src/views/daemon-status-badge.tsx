import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Badge } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IDaemonStatusService } from '../daemon-status/daemon-status.interface';
import { daemonStatusMessages } from './i18n';

export const DaemonStatusBadge = observer(function DaemonStatusBadge() {
  const t = useTranslator(daemonStatusMessages);
  const { status, info, error } = useService(IDaemonStatusService).model;
  if (status === 'disconnected' || !(info || error)) {
    return null;
  }
  const connected = Boolean(info && !error);
  return (
    <Badge variant={connected ? 'success' : 'destructive'}>
      {connected ? t('connected') : t('failed')}
    </Badge>
  );
});
