import { registerScrollbarVisibility } from '@batonai/ui';
import { configure } from 'mobx';
import { createRoot } from 'react-dom/client';
import { createRendererServices, rendererJobs } from './services';
import { AppStartup } from './startup';
import { AppShell } from './startup/app-shell';
import '@batonai/ui/styles.css';

configure({ enforceActions: 'always' });

const element = document.getElementById('root');
if (!element) {
  throw new Error('Missing application root');
}

const appearance = window.matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => {
  document.documentElement.dataset.theme = appearance.matches ? 'dark' : 'light';
};
applyTheme();
appearance.addEventListener('change', applyTheme);
const disposeScrollbarVisibility = registerScrollbarVisibility(document);

const startup = new AppStartup(
  () => createRendererServices(window.desktopBridge),
  rendererJobs,
  import.meta.env.DEV,
);
startup.start();
const root = createRoot(element);
root.render(<AppShell startup={startup} />);

function dispose() {
  window.removeEventListener('beforeunload', dispose);
  appearance.removeEventListener('change', applyTheme);
  disposeScrollbarVisibility();
  root.unmount();
  startup.dispose();
}
window.addEventListener('beforeunload', dispose, { once: true });
if (import.meta.hot) {
  import.meta.hot.dispose(dispose);
}
