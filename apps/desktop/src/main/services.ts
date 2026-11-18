import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { DaemonProcessService } from './services/daemon-process';
import { IDaemonProcessService } from './services/daemon-process.interface';
import { IDesktopEnvironment } from './services/environment.interface';
import { IpcService } from './services/ipc';
import { IIpcService } from './services/ipc.interface';
import { LifecycleService } from './services/lifecycle';
import { ILifecycleService } from './services/lifecycle.interface';
import { ProtocolService } from './services/protocol';
import { IProtocolService } from './services/protocol.interface';
import { WindowService } from './services/window';
import { IWindowService } from './services/window.interface';
export function createMainServices(environment: IDesktopEnvironment) {
  const registry = new ServiceRegistry()
    .registerInstance(IDesktopEnvironment, environment)
    .register(IDaemonProcessService, DaemonProcessService)
    .register(IProtocolService, ProtocolService)
    .register(IIpcService, IpcService)
    .register(IWindowService, WindowService)
    .register(ILifecycleService, LifecycleService);
  return new InstantiationService(registry);
}
export const mainServiceIds = [
  IDesktopEnvironment,
  IDaemonProcessService,
  IProtocolService,
  IIpcService,
  IWindowService,
  ILifecycleService,
] as const;
