import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { DaemonClient } from './daemon-client/daemon-client';
import { IDaemonClient } from './daemon-client/daemon-client.interface';
import { DaemonStream } from './daemon-stream/daemon-stream';
import { IDaemonStream } from './daemon-stream/daemon-stream.interface';

export const configureCoreServices = (useBinaryFormat: boolean) =>
  defineModule((registry: ServiceRegistry<'instantiation' | 'desktopBridge'>) =>
    registry
      .registerWithArgs(IDaemonClient, DaemonClient, [useBinaryFormat])
      .registerWithArgs(IDaemonStream, DaemonStream, [useBinaryFormat]),
  );

export const registerCoreServices = configureCoreServices(true);
