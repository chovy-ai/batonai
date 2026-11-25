import { InstantiationContext } from '@batonai/bedrock/di/react';
import { Spinner } from '@batonai/ui/components';
import { createRoot } from 'react-dom/client';
import { App } from '../app';
import { desktopMessages } from '../desktop-i18n';
import { StartupError } from './startup-error';
import type { StartupView } from './startup-view';

export function createStartupView(element: HTMLElement): StartupView {
  const root = createRoot(element);
  return {
    showStarting() {
      root.render(
        <main className="flex h-dvh flex-col">
          <div
            aria-hidden="true"
            className="baton-drag-region h-(--baton-titlebar-height) shrink-0"
          />
          <p
            className="flex min-h-0 flex-1 items-center justify-center gap-2 text-muted-foreground"
            role="status"
          >
            <Spinner />
            {desktopMessages.t('startingApp')}
          </p>
        </main>,
      );
    },
    showFailure({ job, error }, retry) {
      root.render(
        <main className="flex h-dvh flex-col">
          <div
            aria-hidden="true"
            className="baton-drag-region h-(--baton-titlebar-height) shrink-0"
          />
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-6">
            <StartupError job={job} message={error.message} onRetry={retry} />
          </div>
        </main>,
      );
    },
    render(container) {
      root.render(
        <InstantiationContext instantiationService={container}>
          <App />
        </InstantiationContext>,
      );
    },
    dispose() {
      root.unmount();
    },
  };
}
