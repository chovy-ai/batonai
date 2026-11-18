import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getService } from '@batonai/bedrock/di';
import { app, dialog } from 'electron';
import { createMainServices } from './services';
import { ICertificateService } from './services/certificate.interface';
import { IDaemonChannelService } from './services/daemon-channel.interface';
import { IDaemonProcessService } from './services/daemon-process.interface';
import { IIpcService } from './services/ipc.interface';
import { ILifecycleService } from './services/lifecycle.interface';
import { IProtocolService } from './services/protocol.interface';
import { IWindowService } from './services/window.interface';

const directory = dirname(fileURLToPath(import.meta.url));
const devUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;
const rendererUrl = devUrl ?? 'app://batonai/index.html';
const logPath = resolve(app.getPath('logs'), 'daemon.log');
const services = createMainServices({
  _serviceBrand: undefined,
  daemonPath: app.isPackaged
    ? resolve(process.resourcesPath, 'bin/daemon')
    : resolve(directory, '../../../../bin/daemon'),
  rendererRoot: resolve(directory, '../renderer'),
  preloadPath: resolve(directory, '../preload/index.cjs'),
  logPath,
  rendererUrl,
  allowedOrigin: devUrl ? new URL(devUrl).origin : 'app://batonai',
  development: Boolean(devUrl),
  packaged: app.isPackaged,
  appVersion: app.getVersion(),
  tlsDir: resolve(app.getPath('userData'), app.isPackaged ? 'daemon-tls' : 'daemon-tls-dev'),
});
const lifecycle = getService(services, ILifecycleService);
if (!lifecycle.acquire()) {
  services.dispose();
  app.quit();
} else {
  const daemon = getService(services, IDaemonProcessService);
  lifecycle.install(() => services.dispose());
  getService(services, IProtocolService).registerScheme();
  daemon.onUnexpectedExit((error) => {
    dialog.showErrorBox('BatonAI daemon stopped', `${error.message}\nLogs: ${logPath}`);
    app.quit();
  });
  void Promise.all([daemon.start(), app.whenReady()])
    .then(async () => {
      if (lifecycle.isQuitting) return;
      getService(services, IProtocolService).install();
      getService(services, ICertificateService).install(daemon.getCertificate());
      getService(services, IDaemonChannelService).start();
      getService(services, IIpcService).register();
      await getService(services, IWindowService).create();
    })
    .catch((error: unknown) => {
      if (lifecycle.isQuitting) return;
      dialog.showErrorBox(
        'BatonAI could not start',
        `${error instanceof Error ? error.message : String(error)}\nLogs: ${logPath}`,
      );
      app.quit();
    });
}
