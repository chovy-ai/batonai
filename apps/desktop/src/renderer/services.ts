import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { IDesktopBridge } from '@batonai/core';
import { registerCoreServices } from '@batonai/core/register';
export function createRendererServices(bridge: IDesktopBridge) {
  return new InstantiationService(
    registerCoreServices(new ServiceRegistry().registerInstance(IDesktopBridge, bridge)),
  );
}
