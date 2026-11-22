import { registerScrollbarVisibility } from '@batonai/ui';
import { configure } from 'mobx';
import { createRendererServices, rendererJobs } from './services';
import { AppStartup } from './startup';
import { createStartupView } from './startup/render-app';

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
  () => createStartupView(element),
);
startup.start();

function dispose() {
  window.removeEventListener('beforeunload', dispose);
  appearance.removeEventListener('change', applyTheme);
  disposeScrollbarVisibility();
  startup.dispose();
}
window.addEventListener('beforeunload', dispose, { once: true });
if (import.meta.hot) {
  import.meta.hot.dispose(dispose);
}
