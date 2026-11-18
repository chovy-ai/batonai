import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { configureDataServices, dataServiceIds } from '@batonai/data-service/register';
import {
  configureDaemonStatusFeature,
  daemonStatusJobs,
  daemonStatusServiceIds,
} from '@batonai/feature-daemon-status/register';
import { IDaemonEndpointService, type JobContribution, LifecyclePhase } from '@batonai/infra';
import { configureInfraServices, infraJobs, infraServiceIds } from '@batonai/infra/register';
import { DaemonEndpointService } from './daemon-endpoint/impl/daemon-endpoint-service';
import {
  type DesktopBridgeApi,
  IDesktopBridgeService,
} from './desktop-bridge/desktop-bridge.interface';
import { DesktopBridgeService } from './desktop-bridge/impl/desktop-bridge-service';
import { NativeNavigationJob } from './startup/impl/native-navigation-job';

export function createRendererServices(
  api: DesktopBridgeApi,
  useBinaryFormat = !import.meta.env.DEV,
) {
  const registry = new ServiceRegistry()
    // new:service:register
    .registerWithArgs(IDesktopBridgeService, DesktopBridgeService, [api])
    .register(IDaemonEndpointService, DaemonEndpointService);
  const withInfra = configureInfraServices(useBinaryFormat)(registry);
  const withData = configureDataServices(withInfra);
  const withDaemonStatus = configureDaemonStatusFeature(withData);
  return new InstantiationService(withDaemonStatus);
}

export const rendererServiceIds = [
  IDesktopBridgeService,
  IDaemonEndpointService,
  ...infraServiceIds,
  ...dataServiceIds,
  ...daemonStatusServiceIds,
  // new:feature:ids
  // new:service:ids
] as const;

export const rendererJobs = [
  ...infraJobs,
  ...daemonStatusJobs,
  [LifecyclePhase.Ready, NativeNavigationJob],
  // new:feature:jobs
] as const satisfies readonly JobContribution[];
