import { InstantiationContext } from '@batonai/bedrock/di/react';
import { DaemonStatusPanel } from '@batonai/feature-daemon-status/views';
import { usePersistCallback } from '@batonai/ui';
import { Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { AppStartup } from '.';
import { StartupError } from './startup-error';

interface AppShellProps {
  readonly startup: AppStartup;
}

export const AppShell = observer(function AppShell({ startup }: AppShellProps) {
  const { container, state } = startup.model;
  const retry = usePersistCallback(() => startup.restart());
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-12 sm:px-10 sm:py-16">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">BatonAI</h1>
        <p className="text-muted-foreground">让一个主智能体，调度其余智能体。</p>
      </header>
      {state.status === 'failed' ? (
        <StartupError job={state.job} message={state.error.message} onRetry={retry} />
      ) : state.status === 'running' && container ? (
        <InstantiationContext instantiationService={container}>
          <DaemonStatusPanel />
        </InstantiationContext>
      ) : (
        <p className="flex items-center gap-2 text-muted-foreground" role="status">
          <Spinner />
          正在启动 BatonAI…
        </p>
      )}
    </main>
  );
});
