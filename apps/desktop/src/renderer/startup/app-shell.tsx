import { InstantiationContext } from '@batonai/bedrock/di/react';
import { DaemonStatusPanel } from '@batonai/feature-daemon-status/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import type { AppStartup } from '.';
import styles from './app-shell.module.css';
import { StartupError } from './startup-error';

interface AppShellProps {
  readonly startup: AppStartup;
}

export const AppShell = observer(function AppShell({ startup }: AppShellProps) {
  const { container, state } = startup.model;
  const retry = usePersistCallback(() => startup.restart());
  return (
    <main className={styles.shell}>
      <p>BatonAI · 开发环境</p>
      <h1 className={styles.title}>让一个主智能体，调度其余智能体。</h1>
      {state.status === 'failed' ? (
        <StartupError job={state.job} message={state.error.message} onRetry={retry} />
      ) : state.status === 'running' && container ? (
        <InstantiationContext instantiationService={container}>
          <DaemonStatusPanel />
        </InstantiationContext>
      ) : (
        <p role="status">正在启动 BatonAI…</p>
      )}
    </main>
  );
});
