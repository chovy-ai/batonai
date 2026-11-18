import { expect, it, vi } from 'vitest';
import { createMainServices, mainServiceIds } from './services';

vi.mock('electron', () => ({
  app: {},
  protocol: {},
  net: {},
  ipcMain: { removeHandler: vi.fn() },
  session: {},
  Notification: class {},
  Tray: class {},
  BrowserWindow: class {},
  shell: {},
}));
it('creates every main-process service without starting processes or opening windows', () => {
  const container = createMainServices({
    _serviceBrand: undefined,
    daemonPath: '/unused/daemon',
    rendererRoot: '/unused/renderer',
    preloadPath: '/unused/preload.cjs',
    logPath: '/unused/daemon.log',
    rendererUrl: 'app://batonai/index.html',
    allowedOrigin: 'app://batonai',
    development: false,
    packaged: false,
    appVersion: 'test',
    tlsDir: '/unused/tls',
  });
  container.invokeFunction((accessor) => {
    for (const id of mainServiceIds) expect(accessor.get<(typeof id)['type']>(id)).toBeDefined();
  });
  container.dispose();
});
