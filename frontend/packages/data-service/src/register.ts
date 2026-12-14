import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IAgentConversationDataService } from './agent-conversation-data/contract/agent-conversation-data.interface';
import { AgentConversationDataService } from './agent-conversation-data/internal/agent-conversation-data-service';
import { IAgentDataService } from './agent-data/contract/agent-data.interface';
import { AgentDataService } from './agent-data/internal/agent-data-service';
import { IConversationDraftDataService } from './conversation-draft-data/contract/conversation-draft-data.interface';
import { ConversationDraftDataService } from './conversation-draft-data/internal/conversation-draft-data-service';
import { IConversationPresentationDataService } from './conversation-presentation-data/contract/conversation-presentation-data.interface';
import { ConversationPresentationDataService } from './conversation-presentation-data/internal/conversation-presentation-data-service';
import { IDelegationDataService } from './delegation-data/contract/delegation-data.interface';
import { DelegationDataService } from './delegation-data/internal/delegation-data-service';
import { IFileDataService } from './file-data/contract/file-data.interface';
import { FileDataService } from './file-data/internal/file-data-service';
import { IGithubAuthDataService } from './github-auth-data/contract/github-auth-data.interface';
import { GithubAuthDataService } from './github-auth-data/internal/github-auth-data-service';
import { IGithubPullRequestDataService } from './github-pull-request-data/contract/github-pull-request-data.interface';
import { GithubPullRequestDataService } from './github-pull-request-data/internal/github-pull-request-data-service';
import { IGithubRepoDataService } from './github-repo-data/contract/github-repo-data.interface';
import { GithubRepoDataService } from './github-repo-data/internal/github-repo-data-service';
import { IMemoryDataService } from './memory-data/contract/memory-data.interface';
import { MemoryDataService } from './memory-data/internal/memory-data-service';
import { IPreferencesDataService } from './preferences-data/contract/preferences-data.interface';
import { PreferencesDataService } from './preferences-data/internal/preferences-data-service';
import { IProviderDataService } from './provider-data/contract/provider-data.interface';
import { ProviderDataService } from './provider-data/internal/provider-data-service';
import { IPullRequestPresentationDataService } from './pull-request-presentation-data/contract/pull-request-presentation-data.interface';
import { PullRequestPresentationDataService } from './pull-request-presentation-data/internal/pull-request-presentation-data-service';
import { IResourceDataService } from './resource-data/contract/resource-data.interface';
import { ResourceDataService } from './resource-data/internal/resource-data-service';
import { ISkillDataService } from './skill-data/contract/skill-data.interface';
import { SkillDataService } from './skill-data/internal/skill-data-service';

type RequiredServices =
  | 'instantiation'
  | 'daemonTransportService'
  | 'daemonStreamService'
  | 'appStorageService'
  | 'cloudTransportService';
type DataServices = (typeof dataServiceIds)[number]['name'];
type DataRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | DataServices, DataServices>
>;

export const configureDataServices: DataRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      // new:service:register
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
