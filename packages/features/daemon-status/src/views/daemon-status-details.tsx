import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import { IDaemonStatusService } from '../daemon-status/daemon-status.interface';

export const DaemonStatusDetails = observer(function DaemonStatusDetails() {
  const { info } = useService(IDaemonStatusService).model;
  if (!info) {
    return null;
  }
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
      <dt className="text-muted-foreground">版本</dt>
      <dd className="break-words">{info.version}</dd>
      <dt className="text-muted-foreground">进程号</dt>
      <dd>{info.pid}</dd>
      <dt className="text-muted-foreground">启动时间</dt>
      <dd>
        <time dateTime={info.startedAt.toISOString()}>{info.startedAt.toLocaleString()}</time>
      </dd>
    </dl>
  );
});
