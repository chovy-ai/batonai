import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import { IDaemonStatusService } from '../daemon-status/daemon-status.interface';
import { DaemonStatusDetails } from './daemon-status-details';

export const DaemonStatusPanel = observer(function DaemonStatusPanel() {
  const { status } = useService(IDaemonStatusService).model;
  if (status === 'disconnected') {
    return <p role="status">Daemon 已断开，正在重连…</p>;
  }
  return <DaemonStatusDetails />;
});
