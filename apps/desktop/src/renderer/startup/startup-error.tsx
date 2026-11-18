import { memo } from 'react';
import styles from './startup-error.module.css';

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
  return (
    <section className={styles.error} role="alert">
      <h2>BatonAI 启动失败</h2>
      <p>启动任务：{job}</p>
      <p>{message}</p>
      <p>日志位于应用日志目录下的 daemon.log。</p>
      <button type="button" onClick={onRetry}>
        重试
      </button>
    </section>
  );
});
