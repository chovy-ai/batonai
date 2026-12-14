import { expect, it, vi } from 'vitest';
import { createMainServices, mainServiceIds } from './services';

vi.mock('electron', () => ({
  app: { getPath: () => '/unused', getVersion: () => 'test', isPackaged: false },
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
  const container = createMainServices('/unused/main');
  container.invokeFunction((accessor) => {
    for (const id of mainServiceIds) {
      expect(accessor.get<(typeof id)['type']>(id)).toBeDefined();
    }
  });
  container.dispose();
});
