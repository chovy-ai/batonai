import { useService } from '@batonai/bedrock/di/react';
import { SettingsRow } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IDaemonStatusService } from '../daemon-status/daemon-status.interface';

const startedAt = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });

export const DaemonStatusDetails = observer(function DaemonStatusDetails() {
  const { info } = useService(IDaemonStatusService).model;
  if (!info) {
    return null;
  }
  return (
    <>
      <SettingsRow label="版本">
        <span className="font-mono text-label break-words text-muted-foreground tabular-nums">
          {info.version}
        </span>
      </SettingsRow>
      <SettingsRow label="进程号">
        <span className="font-mono text-label text-muted-foreground tabular-nums">{info.pid}</span>
      </SettingsRow>
      <SettingsRow label="启动时间">
        <time
          className="text-label text-muted-foreground tabular-nums"
          dateTime={info.startedAt.toISOString()}
        >
          {startedAt.format(info.startedAt)}
        </time>
      </SettingsRow>
    </>
  );
});
