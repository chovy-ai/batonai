import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { type DesktopBridgeApi, IDesktopBridgeService } from '@batonai/core';
import { configureCoreServices, coreServiceIds } from '@batonai/core/register';
import { DesktopBridgeService } from './desktop-bridge/impl/desktop-bridge-service';

export function createRendererServices(
  api: DesktopBridgeApi,
  useBinaryFormat = !import.meta.env.DEV,
) {
  const registry = new ServiceRegistry()
    // new:service:register
    .registerWithArgs(IDesktopBridgeService, DesktopBridgeService, [api]);
  return new InstantiationService(configureCoreServices(useBinaryFormat)(registry));
}

export const rendererServiceIds = [
  IDesktopBridgeService,
  ...coreServiceIds,
  // new:service:ids
] as const;
