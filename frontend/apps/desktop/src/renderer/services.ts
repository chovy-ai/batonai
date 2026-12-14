import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { configureDataServices, dataServiceIds } from '@batonai/data-service/register';
import {
  configureConversationFeature,
  conversationServiceIds,
} from '@batonai/feature-conversation/register';
import {
  configureConversationListFeature,
  conversationListJobs,
  conversationListServiceIds,
} from '@batonai/feature-conversation-list/register';
import { configureMemoryFeature, memoryServiceIds } from '@batonai/feature-memory/register';
import {
  configurePullRequestFeature,
  pullRequestJobs,
  pullRequestServiceIds,
} from '@batonai/feature-pull-request/register';
import {
  configureSettingsFeature,
  settingsJobs,
  settingsServiceIds,
} from '@batonai/feature-settings/register';
import {
  IDaemonEndpointService,
  IHostFileService,
  type JobContribution,
  LifecyclePhase,
} from '@batonai/infra';
import { IHostWebPreviewService } from '@batonai/infra/host-web-preview';
import { configureInfraServices, infraJobs, infraServiceIds } from '@batonai/infra/register';
import { configureSessionBase, sessionBaseServiceIds } from '@batonai/session-base/register';
import { DaemonEndpointService } from './daemon-endpoint/internal/daemon-endpoint-service';
import {
  type DesktopBridgeApi,
  IDesktopBridgeService,
} from './desktop-bridge/contract/desktop-bridge.interface';
import { DesktopBridgeService } from './desktop-bridge/internal/desktop-bridge-service';
import { HostFileService } from './host-file/internal/host-file-service';
import { HostWebPreviewService } from './host-web-preview/internal/host-web-preview-service';
import { IShellService } from './shell/contract/shell.interface';
import { ShellService } from './shell/internal/shell-service';
import { ShellStartupJob } from './shell/internal/shell-startup-job';
import { appStartupJobs } from './startup';

export function createRendererServices(
  api: DesktopBridgeApi,
  useBinaryFormat = !import.meta.env.DEV,
  cloudServerUrl = import.meta.env.BATONAI_SERVER_URL ?? '',
) {
  const registry = new ServiceRegistry()
    // new:service:register
    .registerWithArgs(IDesktopBridgeService, DesktopBridgeService, [api])
    .register(IHostWebPreviewService, HostWebPreviewService)
    .register(IDaemonEndpointService, DaemonEndpointService)
    .register(IHostFileService, HostFileService);
  const withInfra = configureInfraServices(useBinaryFormat, cloudServerUrl)(registry);
  const withData = configureDataServices(withInfra);
  const withSessionBase = configureSessionBase(withData);
  const withConversationList = configureConversationListFeature(withSessionBase);
  const withConversation = configureConversationFeature(withConversationList);
  const withMemory = configureMemoryFeature(withConversation);
  const withPullRequest = configurePullRequestFeature(withMemory);
  const withSettings = configureSettingsFeature(withPullRequest);
  const withShell = withSettings.register(IShellService, ShellService);
  return new InstantiationService(withShell);
}

export const rendererServiceIds = [
  IDesktopBridgeService,
  IDaemonEndpointService,
  IHostFileService,
  ...infraServiceIds,
  ...dataServiceIds,
  ...sessionBaseServiceIds,
  ...conversationListServiceIds,
  ...conversationServiceIds,
  ...memoryServiceIds,
  ...pullRequestServiceIds,
  ...settingsServiceIds,
  // new:feature:ids
  // new:service:ids
  IHostWebPreviewService,
  IShellService,
] as const;

export const rendererJobs = [
  ...infraJobs,
  ...appStartupJobs,
  ...conversationListJobs,
  ...pullRequestJobs,
  ...settingsJobs,
  [LifecyclePhase.Ready, ShellStartupJob],
  // new:feature:jobs
] as const satisfies readonly JobContribution[];
