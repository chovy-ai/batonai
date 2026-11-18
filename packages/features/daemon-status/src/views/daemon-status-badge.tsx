import { useService } from '@batonai/bedrock/di/react';
import { Badge } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IDaemonStatusService } from '../daemon-status/daemon-status.interface';

export const DaemonStatusBadge = observer(function DaemonStatusBadge() {
  const { status, info, error } = useService(IDaemonStatusService).model;
  if (status === 'disconnected' || !(info || error)) {
    return null;
  }
  const connected = Boolean(info && !error);
  return (
    <Badge variant={connected ? 'success' : 'destructive'}>
      {connected ? '已连接' : '连接失败'}
    </Badge>
  );
});
