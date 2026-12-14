import { initLocale, initTheme, themeManager } from '@batonai/ui';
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
const syncNativeTheme = () => {
  void window.desktopBridge?.setTheme?.(themeManager.getSnapshot().mode)?.catch(() => undefined);
};
syncNativeTheme();
const unsubscribeThemeSync = themeManager.subscribe(syncNativeTheme);

const startup = new AppStartup(
  () => createRendererServices(window.desktopBridge),
  rendererJobs,
  import.meta.env.DEV,
  () => createStartupView(element),
);
startup.start();

function dispose() {
  window.removeEventListener('beforeunload', dispose);
  unsubscribeThemeSync();
  disposeTheme();
  startup.dispose();
}
window.addEventListener('beforeunload', dispose, { once: true });
if (import.meta.hot) {
  import.meta.hot.dispose(dispose);
}
