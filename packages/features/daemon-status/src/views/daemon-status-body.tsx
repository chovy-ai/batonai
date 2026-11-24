import { useService } from '@batonai/bedrock/di/react';
import { CopyButton, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IDaemonStatusService } from '../daemon-status/daemon-status.interface';
import { DaemonStatusDetails } from './daemon-status-details';

export const DaemonStatusBody = observer(function DaemonStatusBody() {
  const { status, info, error } = useService(IDaemonStatusService).model;
  if (status === 'disconnected') {
    return (
      <p
        className="flex items-center gap-2 px-4 py-3 text-label text-muted-foreground"
        role="status"
      >
        <Spinner />
        正在重新连接…
      </p>
    );
  }
  if (error) {
    return (
      <div className="flex items-start justify-between gap-2 px-4 py-3">
        <p className="min-w-0 break-words text-sm text-destructive" role="alert">
          无法连接本地服务：{error.message}
        </p>
        {error.diagnostic && (
          <CopyButton
            size="icon-xs"
            value={error.diagnostic}
            label="复制诊断信息"
            errorLabel="复制失败，请重试"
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
        连接中…
      </p>
    );
  }
  return <DaemonStatusDetails />;
});
