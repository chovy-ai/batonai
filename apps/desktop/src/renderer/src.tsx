import { IDaemonStreamService, IDesktopBridgeService } from '@batonai/core';
import { InstantiationContext, useService } from '@batonai/ui';
import { configure } from 'mobx';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { DaemonStatus } from './daemon-status';
import { createRendererServices } from './services';
import '@batonai/ui/styles.css';

function App() {
  const stream = useService(IDaemonStreamService);
  const bridge = useService(IDesktopBridgeService);
  useEffect(() => {
    const unsubscribe = bridge.onNativeNavigation((destination) => {
      window.location.hash = destination;
    });
    stream.start();
    return unsubscribe;
  }, [bridge, stream]);
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-12 sm:px-10 sm:py-16">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">BatonAI</h1>
        <p className="text-muted-foreground">让一个主智能体，调度其余智能体。</p>
      </header>
      <DaemonStatus />
    </main>
  );
}

configure({ enforceActions: 'always' });
const element = document.getElementById('root');
if (!element) {
  throw new Error('Missing application root');
}
const services = createRendererServices(window.desktopBridge);
const appearance = window.matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => {
  document.documentElement.dataset.theme = appearance.matches ? 'dark' : 'light';
};
applyTheme();
appearance.addEventListener('change', applyTheme);

const root = createRoot(element);
root.render(
  <InstantiationContext instantiationService={services}>
    <App />
  </InstantiationContext>,
);

function dispose() {
  window.removeEventListener('beforeunload', dispose);
  appearance.removeEventListener('change', applyTheme);
  root.unmount();
  services.dispose();
}
window.addEventListener('beforeunload', dispose, { once: true });
if (import.meta.hot) {
  import.meta.hot.dispose(dispose);
}
