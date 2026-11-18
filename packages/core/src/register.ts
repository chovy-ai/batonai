import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { DaemonClient } from './daemon-client/daemon-client';
import { IDaemonClient } from './daemon-client/daemon-client.interface';
export const registerCoreServices = defineModule(
  (registry: ServiceRegistry<'instantiation' | 'desktopBridge'>) =>
    registry.register(IDaemonClient, DaemonClient),
);
