import { initLocale, initTheme, registerScrollbarVisibility } from '@batonai/ui';
import { configure } from 'mobx';
import { createRendererServices, rendererJobs } from './services';
import { AppStartup } from './startup';
import { createStartupView } from './startup/render-app';

configure({ enforceActions: 'always' });

const element = document.getElementById('root');
if (!element) {
  throw new Error('Missing application root');
}

initLocale();
const disposeTheme = initTheme();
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
  disposeTheme();
  disposeScrollbarVisibility();
  startup.dispose();
}
window.addEventListener('beforeunload', dispose, { once: true });
if (import.meta.hot) {
  import.meta.hot.dispose(dispose);
}
