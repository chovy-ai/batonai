import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { configureDataServices, dataServiceIds } from '@batonai/data-service/register';
import {
  agentConversationJobs,
  agentConversationServiceIds,
  configureAgentConversationFeature,
} from '@batonai/feature-agent-conversation/register';
import {
  configureDaemonStatusFeature,
  daemonStatusJobs,
  daemonStatusServiceIds,
} from '@batonai/feature-daemon-status/register';
import {
  IDaemonEndpointService,
  IHostFileService,
  type JobContribution,
  LifecyclePhase,
} from '@batonai/infra';
import { configureInfraServices, infraJobs, infraServiceIds } from '@batonai/infra/register';
import { DaemonEndpointService } from './daemon-endpoint/impl/daemon-endpoint-service';
import {
  type DesktopBridgeApi,
  IDesktopBridgeService,
} from './desktop-bridge/desktop-bridge.interface';
import { DesktopBridgeService } from './desktop-bridge/impl/desktop-bridge-service';
import { HostFileService } from './host-file/impl/host-file-service';
import { NativeNavigationJob } from './startup/impl/native-navigation-job';

export function createRendererServices(
  api: DesktopBridgeApi,
  useBinaryFormat = !import.meta.env.DEV,
) {
  const registry = new ServiceRegistry()
    // new:service:register
    .registerWithArgs(IDesktopBridgeService, DesktopBridgeService, [api])
    .register(IDaemonEndpointService, DaemonEndpointService)
    .register(IHostFileService, HostFileService);
  const withInfra = configureInfraServices(useBinaryFormat)(registry);
  const withData = configureDataServices(withInfra);
  const withDaemonStatus = configureDaemonStatusFeature(withData);
  const withAgentConversation = configureAgentConversationFeature(withDaemonStatus);
  return new InstantiationService(withAgentConversation);
}

export const rendererServiceIds = [
  IDesktopBridgeService,
  IDaemonEndpointService,
  IHostFileService,
  ...infraServiceIds,
  ...dataServiceIds,
  ...daemonStatusServiceIds,
  // new:feature:ids
  ...agentConversationServiceIds,
  // new:service:ids
] as const;

export const rendererJobs = [
  ...infraJobs,
  ...daemonStatusJobs,
  [LifecyclePhase.Ready, NativeNavigationJob],
  // new:feature:jobs
  ...agentConversationJobs,
] as const satisfies readonly JobContribution[];
