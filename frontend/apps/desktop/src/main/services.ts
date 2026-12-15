import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { ICertificateService } from './services/certificate';
import { CertificateService } from './services/certificate/internal/certificate-service';
import { IDaemonChannelService } from './services/daemon-channel';
import { DaemonChannelService } from './services/daemon-channel/internal/daemon-channel-service';
import { IDaemonProcessService } from './services/daemon-process';
import { DaemonProcessService } from './services/daemon-process/internal/daemon-process-service';
import { IDesktopEnvironmentService } from './services/desktop-environment';
import { DesktopEnvironmentService } from './services/desktop-environment/internal/desktop-environment-service';
import { IIpcService } from './services/ipc';
import { IpcService } from './services/ipc/internal/ipc-service';
import { ILifecycleService } from './services/lifecycle';
import { LifecycleService } from './services/lifecycle/internal/lifecycle-service';
import { INativeService } from './services/native';
import { NativeService } from './services/native/internal/native-service';
import { IProtocolService } from './services/protocol';
import { ProtocolService } from './services/protocol/internal/protocol-service';
import { IWebPreviewService } from './services/web-preview';
import { WebPreviewService } from './services/web-preview/internal/web-preview-service';
import { IWindowService } from './services/window';
import { WindowService } from './services/window/internal/window-service';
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
