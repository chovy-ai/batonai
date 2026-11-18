import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IDaemonClientService } from './daemon-client';
import { DaemonClientService } from './daemon-client/impl/daemon-client-service';
import { IDaemonInfoService } from './daemon-info';
import { DaemonInfoService } from './daemon-info/impl/daemon-info-service';
import { IDaemonStreamService } from './daemon-stream';
import { DaemonStreamService } from './daemon-stream/impl/daemon-stream-service';

export const configureCoreServices = (useBinaryFormat: boolean) =>
  defineModule((registry: ServiceRegistry<'instantiation' | 'desktopBridgeService'>) =>
    registry
      // new:service:register
      .registerWithArgs(IDaemonClientService, DaemonClientService, [useBinaryFormat])
      .registerWithArgs(IDaemonStreamService, DaemonStreamService, [useBinaryFormat])
      .register(IDaemonInfoService, DaemonInfoService),
  );

export const coreServiceIds = [
  IDaemonClientService,
  IDaemonStreamService,
  IDaemonInfoService,
  // new:service:ids
] as const;

export const registerCoreServices = configureCoreServices(true);
