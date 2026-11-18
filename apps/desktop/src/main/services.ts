import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { CertificateService } from './services/certificate';
import { ICertificateService } from './services/certificate.interface';
import { DaemonChannelService } from './services/daemon-channel';
import { IDaemonChannelService } from './services/daemon-channel.interface';
import { DaemonProcessService } from './services/daemon-process';
import { IDaemonProcessService } from './services/daemon-process.interface';
import { IDesktopEnvironment } from './services/environment.interface';
import { IpcService } from './services/ipc';
import { IIpcService } from './services/ipc.interface';
import { LifecycleService } from './services/lifecycle';
import { ILifecycleService } from './services/lifecycle.interface';
import { NativeService } from './services/native';
import { INativeService } from './services/native.interface';
import { ProtocolService } from './services/protocol';
import { IProtocolService } from './services/protocol.interface';
import { WindowService } from './services/window';
import { IWindowService } from './services/window.interface';
export function createMainServices(environment: IDesktopEnvironment) {
  const registry = new ServiceRegistry()
    .registerInstance(IDesktopEnvironment, environment)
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
  IDesktopEnvironment,
  ICertificateService,
  IDaemonProcessService,
  IProtocolService,
  IIpcService,
  IWindowService,
  INativeService,
  IDaemonChannelService,
  ILifecycleService,
] as const;
