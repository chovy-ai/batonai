import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getService } from '@batonai/bedrock/di';
import { app, dialog } from 'electron';
import { createMainServices } from './services';
import { ICertificateService } from './services/certificate/contract/certificate.interface';
import { IDaemonChannelService } from './services/daemon-channel/contract/daemon-channel.interface';
import { IDaemonProcessService } from './services/daemon-process/contract/daemon-process.interface';
import { IIpcService } from './services/ipc/contract/ipc.interface';
import { ILifecycleService } from './services/lifecycle/contract/lifecycle.interface';
import { IProtocolService } from './services/protocol/contract/protocol.interface';
import { IWindowService } from './services/window/contract/window.interface';

const directory = dirname(fileURLToPath(import.meta.url));
const services = createMainServices(directory);
const lifecycle = getService(services, ILifecycleService);
if (!lifecycle.acquire()) {
  services.dispose();
  app.quit();
} else {
  const daemon = getService(services, IDaemonProcessService);
  lifecycle.install(() => services.dispose());
  getService(services, IProtocolService).registerScheme();
  daemon.onUnexpectedExit((error) => {
    dialog.showErrorBox('BatonAI daemon stopped', error.message);
    app.quit();
  });
  void Promise.all([daemon.start(), app.whenReady()])
    .then(async () => {
      if (lifecycle.isQuitting) {
        return;
      }
      getService(services, IProtocolService).install();
      getService(services, ICertificateService).install(daemon.getCertificate());
      getService(services, IDaemonChannelService).start();
      getService(services, IIpcService).register();
      await getService(services, IWindowService).create();
    })
    .catch((error: unknown) => {
      if (lifecycle.isQuitting) {
        return;
      }
      dialog.showErrorBox(
        'BatonAI could not start',
        error instanceof Error ? error.message : String(error),
      );
      app.quit();
    });
}
