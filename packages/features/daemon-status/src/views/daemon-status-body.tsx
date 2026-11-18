import { useService } from '@batonai/bedrock/di/react';
import { Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IDaemonStatusService } from '../daemon-status/daemon-status.interface';
import { DaemonStatusDetails } from './daemon-status-details';

export const DaemonStatusBody = observer(function DaemonStatusBody() {
  const { status, info, error } = useService(IDaemonStatusService).model;
  if (status === 'disconnected') {
    return (
      <p className="flex items-center gap-2 text-muted-foreground" role="status">
        <Spinner />
        正在重新连接…
      </p>
    );
  }
  if (error) {
    return (
      <p className="break-words text-sm text-destructive" role="alert">
        无法连接本地服务：{error}
      </p>
    );
  }
  if (!info) {
    return (
      <p className="flex items-center gap-2 text-muted-foreground" role="status">
        <Spinner />
        连接中…
      </p>
    );
  }
  return <DaemonStatusDetails />;
});
