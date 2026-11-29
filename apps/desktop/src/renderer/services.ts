import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { configureDataServices, dataServiceIds } from '@batonai/data-service/register';
import {
  configureDelegationBase,
  delegationBaseJobs,
  delegationBaseServiceIds,
} from '@batonai/delegation-base/register';
import {
  IDaemonEndpointService,
  IHostFileService,
  type JobContribution,
  LifecyclePhase,
} from '@batonai/infra';
import { IHostWebPreviewService } from '@batonai/infra/host-web-preview';
import { configureInfraServices, infraJobs, infraServiceIds } from '@batonai/infra/register';
import { configureSessionBase, sessionBaseServiceIds } from '@batonai/session-base/register';
import { DaemonEndpointService } from './daemon-endpoint/impl/daemon-endpoint-service';
import {
  type DesktopBridgeApi,
  IDesktopBridgeService,
} from './desktop-bridge/desktop-bridge.interface';
import { DesktopBridgeService } from './desktop-bridge/impl/desktop-bridge-service';
import { HostFileService } from './host-file/impl/host-file-service';
import { HostWebPreviewService } from './host-web-preview/impl/host-web-preview-service';
import { appStartupJobs } from './startup';
import { UiConfigurationService } from './ui-configuration/impl/ui-configuration-service';
import { agentModule } from './ui-configuration/registrations/agent/register';
import { conversationRoutes } from './ui-configuration/registrations/agent-conversation/conversation-routes';
import { agentConversationModule } from './ui-configuration/registrations/agent-conversation/register';
import { daemonStatusModule } from './ui-configuration/registrations/daemon-status';
import { DelegationNavigationJob } from './ui-configuration/registrations/delegation/delegation-navigation-job';
import { delegationPages } from './ui-configuration/registrations/delegation/register';
import { plannedPages } from './ui-configuration/registrations/planned-pages';
import { taskBoardModule } from './ui-configuration/registrations/task-board/register';
import {
  IUiConfigurationService,
  type UIConfiguration,
} from './ui-configuration/ui-configuration.interface';

const uiConfiguration: UIConfiguration = {
  defaultPageId: conversationRoutes.list,
  pages: [
    ...daemonStatusModule.pages,
    ...agentConversationModule.pages,
    ...taskBoardModule.pages,
    ...agentModule.pages,
    ...plannedPages,
    ...delegationPages,
  ],
  createTab: agentConversationModule.createTab,
};
const { serviceIds: agentServiceIds, jobs: agentJobs } = agentModule;
const { serviceIds: daemonStatusServiceIds, jobs: daemonStatusJobs } = daemonStatusModule;
const { serviceIds: agentConversationServiceIds, jobs: agentConversationJobs } =
  agentConversationModule;
const { serviceIds: taskBoardServiceIds, jobs: taskBoardJobs } = taskBoardModule;

function getTabStorage() {
  return typeof window === 'undefined' ? undefined : window.localStorage;
}

export function createRendererServices(
  api: DesktopBridgeApi,
  useBinaryFormat = !import.meta.env.DEV,
) {
  const registry = new ServiceRegistry()
    // new:service:register
    .registerWithArgs(IUiConfigurationService, UiConfigurationService, [
      uiConfiguration,
      getTabStorage,
    ])
    .registerWithArgs(IDesktopBridgeService, DesktopBridgeService, [api])
    .register(IHostWebPreviewService, HostWebPreviewService)
    .register(IDaemonEndpointService, DaemonEndpointService)
    .register(IHostFileService, HostFileService);
  const withInfra = configureInfraServices(useBinaryFormat)(registry);
  const withData = configureDataServices(withInfra);
  const withDaemonStatus = daemonStatusModule.configureServices(
    configureDelegationBase(configureSessionBase(withData)),
  );
  const withAgentConversation = agentConversationModule.configureServices(withDaemonStatus);
  const withAgent = agentModule.configureServices(withAgentConversation);
  const withTaskBoard = taskBoardModule.configureServices(withAgent);
  return new InstantiationService(withTaskBoard);
}

export const rendererServiceIds = [
  IDesktopBridgeService,
  IDaemonEndpointService,
  IHostFileService,
  ...infraServiceIds,
  ...dataServiceIds,
  ...sessionBaseServiceIds,
  ...delegationBaseServiceIds,
  ...daemonStatusServiceIds,
  // new:feature:ids
  ...agentServiceIds,
  ...agentConversationServiceIds,
  ...taskBoardServiceIds,
  // new:service:ids
  IHostWebPreviewService,
  IUiConfigurationService,
] as const;

export const rendererJobs = [
  ...infraJobs,
  ...delegationBaseJobs,
  [LifecyclePhase.Ready, DelegationNavigationJob],
  ...daemonStatusJobs,
  ...appStartupJobs,
  // new:feature:jobs
  ...agentJobs,
  ...agentConversationJobs,
  ...taskBoardJobs,
] as const satisfies readonly JobContribution[];
