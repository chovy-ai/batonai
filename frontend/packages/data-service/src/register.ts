import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IAgentConversationDataService } from './agent-conversation-data';
import { AgentConversationDataService } from './agent-conversation-data/internal/agent-conversation-data-service';
import { IAgentDataService } from './agent-data';
import { AgentDataService } from './agent-data/internal/agent-data-service';
import { ICloudSandboxDataService } from './cloud-sandbox-data';
import { CloudSandboxDataService } from './cloud-sandbox-data/internal/cloud-sandbox-data-service';
import { IConversationDraftDataService } from './conversation-draft-data';
import { ConversationDraftDataService } from './conversation-draft-data/internal/conversation-draft-data-service';
import { IConversationPresentationDataService } from './conversation-presentation-data';
import { ConversationPresentationDataService } from './conversation-presentation-data/internal/conversation-presentation-data-service';
import { IDelegationDataService } from './delegation-data';
import { DelegationDataService } from './delegation-data/internal/delegation-data-service';
import { IFileDataService } from './file-data';
import { FileDataService } from './file-data/internal/file-data-service';
import { IGithubAuthDataService } from './github-auth-data';
import { GithubAuthDataService } from './github-auth-data/internal/github-auth-data-service';
import { IGithubPullRequestDataService } from './github-pull-request-data';
import { GithubPullRequestDataService } from './github-pull-request-data/internal/github-pull-request-data-service';
import { IGithubRepoDataService } from './github-repo-data';
import { GithubRepoDataService } from './github-repo-data/internal/github-repo-data-service';
import { IMemoryDataService } from './memory-data';
import { MemoryDataService } from './memory-data/internal/memory-data-service';
import { IPreferencesDataService } from './preferences-data';
import { PreferencesDataService } from './preferences-data/internal/preferences-data-service';
import { IProviderDataService } from './provider-data';
import { ProviderDataService } from './provider-data/internal/provider-data-service';
import { IPullRequestPresentationDataService } from './pull-request-presentation-data';
import { PullRequestPresentationDataService } from './pull-request-presentation-data/internal/pull-request-presentation-data-service';
import { IResourceDataService } from './resource-data';
import { ResourceDataService } from './resource-data/internal/resource-data-service';
import { IShellLayoutDataService } from './shell-layout-data';
import { ShellLayoutDataService } from './shell-layout-data/internal/shell-layout-data-service';
import { ISkillDataService } from './skill-data';
import { SkillDataService } from './skill-data/internal/skill-data-service';

type RequiredServices =
  | 'instantiation'
  | 'daemonTransportService'
  | 'daemonStreamService'
  | 'appStorageService'
  | 'cloudTransportService'
  | 'cloudStreamService';
type DataServices = (typeof dataServiceIds)[number]['name'];
type DataRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | DataServices, DataServices>
>;

export const configureDataServices: DataRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      // new:service:register
      .register(IShellLayoutDataService, ShellLayoutDataService)
      .register(ICloudSandboxDataService, CloudSandboxDataService)
      .register(IResourceDataService, ResourceDataService)
      .register(IPreferencesDataService, PreferencesDataService)
      .register(IDelegationDataService, DelegationDataService)
      .register(IMemoryDataService, MemoryDataService)
      .register(ISkillDataService, SkillDataService)
      .register(IConversationPresentationDataService, ConversationPresentationDataService)
      .register(IConversationDraftDataService, ConversationDraftDataService)
      .register(IFileDataService, FileDataService)
      .register(IGithubAuthDataService, GithubAuthDataService)
      .register(IGithubRepoDataService, GithubRepoDataService)
      .register(IGithubPullRequestDataService, GithubPullRequestDataService)
      .register(IPullRequestPresentationDataService, PullRequestPresentationDataService)
      .register(IProviderDataService, ProviderDataService)
      .register(IAgentDataService, AgentDataService)
      .register(IAgentConversationDataService, AgentConversationDataService),
);

export const dataServiceIds = [
  // new:service:ids
  IShellLayoutDataService,
  ICloudSandboxDataService,
  IResourceDataService,
  IPreferencesDataService,
  IDelegationDataService,
  IMemoryDataService,
  ISkillDataService,
  IConversationPresentationDataService,
  IConversationDraftDataService,
  IFileDataService,
  IGithubAuthDataService,
  IGithubRepoDataService,
  IGithubPullRequestDataService,
  IPullRequestPresentationDataService,
  IProviderDataService,
  IAgentDataService,
  IAgentConversationDataService,
] as const;
