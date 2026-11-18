import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { IDesktopBridge } from '@batonai/core';
import { configureCoreServices } from '@batonai/core/register';
export function createRendererServices(
  bridge: IDesktopBridge,
  useBinaryFormat = !import.meta.env.DEV,
) {
  return new InstantiationService(
    configureCoreServices(useBinaryFormat)(
      new ServiceRegistry().registerInstance(IDesktopBridge, bridge),
    ),
  );
}
