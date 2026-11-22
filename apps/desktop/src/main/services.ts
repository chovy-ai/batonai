import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { ICertificateService } from './services/certificate/certificate.interface';
import { CertificateService } from './services/certificate/impl/certificate-service';
import { IDaemonChannelService } from './services/daemon-channel/daemon-channel.interface';
import { DaemonChannelService } from './services/daemon-channel/impl/daemon-channel-service';
import { IDaemonProcessService } from './services/daemon-process/daemon-process.interface';
import { DaemonProcessService } from './services/daemon-process/impl/daemon-process-service';
import { IDesktopEnvironmentService } from './services/desktop-environment/desktop-environment.interface';
import { DesktopEnvironmentService } from './services/desktop-environment/impl/desktop-environment-service';
import { IpcService } from './services/ipc/impl/ipc-service';
import { IIpcService } from './services/ipc/ipc.interface';
import { LifecycleService } from './services/lifecycle/impl/lifecycle-service';
import { ILifecycleService } from './services/lifecycle/lifecycle.interface';
import { NativeService } from './services/native/impl/native-service';
import { INativeService } from './services/native/native.interface';
import { ProtocolService } from './services/protocol/impl/protocol-service';
import { IProtocolService } from './services/protocol/protocol.interface';
import { WebPreviewService } from './services/web-preview/impl/web-preview-service';
import { IWebPreviewService } from './services/web-preview/web-preview.interface';
import { WindowService } from './services/window/impl/window-service';
import { IWindowService } from './services/window/window.interface';
export function createMainServices(entryDirectory: string) {
  const registry = new ServiceRegistry()
    // new:service:register
    .register(IWebPreviewService, WebPreviewService)
    .registerWithArgs(IDesktopEnvironmentService, DesktopEnvironmentService, [entryDirectory])
    .register(ICertificateService, CertificateService)
    .register(IDaemonProcessService, DaemonProcessService)
    .register(IProtocolService, ProtocolService)
    .register(IIpcService, IpcService)
    .register(IWindowService, WindowService)
    .register(INativeService, NativeService)
    .register(IDaemonChannelService, DaemonChannelService)
    .register(ILifecycleService, LifecycleService);
  return new InstantiationService(registry);
}
export const mainServiceIds = [
  IDesktopEnvironmentService,
  ICertificateService,
  IDaemonProcessService,
  IProtocolService,
  IIpcService,
  IWindowService,
  INativeService,
  IDaemonChannelService,
  ILifecycleService,
  // new:service:ids
  IWebPreviewService,
] as const;
