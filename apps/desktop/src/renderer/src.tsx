import { configure } from 'mobx';
import { createRoot } from 'react-dom/client';
import { createRendererServices, rendererJobs } from './services';
import { AppStartup } from './startup';
import { AppShell } from './startup/app-shell';
import './style.css';

configure({ enforceActions: 'always' });

const element = document.getElementById('root');
if (!element) {
  throw new Error('Missing application root');
}

const startup = new AppStartup(
  () => createRendererServices(window.desktopBridge),
  rendererJobs,
  import.meta.env.DEV,
);
startup.start();
const root = createRoot(element);
root.render(<AppShell startup={startup} />);

const dispose = () => {
  root.unmount();
  startup.dispose();
};
window.addEventListener('beforeunload', dispose, { once: true });
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.removeEventListener('beforeunload', dispose);
    dispose();
  });
}
