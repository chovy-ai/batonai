import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import { IDaemonStatusService } from '../daemon-status/daemon-status.interface';
import styles from './daemon-status-details.module.css';

export const DaemonStatusDetails = observer(function DaemonStatusDetails() {
  const { info, error } = useService(IDaemonStatusService).model;
  if (error) {
    return <p role="alert">连接失败：{error}</p>;
  }
  if (!info) {
    return <p role="status">正在连接本地 daemon…</p>;
  }
  return (
    <section className={styles.details} aria-label="Daemon 信息">
      <h2>Daemon 已连接</h2>
      <dl className={styles.metadata}>
        <dt>版本</dt>
        <dd>{info.version}</dd>
        <dt>进程号</dt>
        <dd>{info.pid}</dd>
        <dt>启动时间</dt>
        <dd>{info.startedAt.toLocaleString()}</dd>
      </dl>
    </section>
  );
});
