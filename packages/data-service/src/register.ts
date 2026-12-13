import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IAgentConversationDataService } from './agent-conversation-data/agent-conversation-data.interface';
import { AgentConversationDataService } from './agent-conversation-data/impl/agent-conversation-data-service';
import { IAgentDataService } from './agent-data/agent-data.interface';
import { AgentDataService } from './agent-data/impl/agent-data-service';
import { IConversationDraftDataService } from './conversation-draft-data/conversation-draft-data.interface';
import { ConversationDraftDataService } from './conversation-draft-data/impl/conversation-draft-data-service';
import { IConversationPresentationDataService } from './conversation-presentation-data/conversation-presentation-data.interface';
import { ConversationPresentationDataService } from './conversation-presentation-data/impl/conversation-presentation-data-service';
import { IDelegationDataService } from './delegation-data/delegation-data.interface';
import { DelegationDataService } from './delegation-data/impl/delegation-data-service';
import { IFileDataService } from './file-data/file-data.interface';
import { FileDataService } from './file-data/impl/file-data-service';
import { IGithubAuthDataService } from './github-auth-data/github-auth-data.interface';
import { GithubAuthDataService } from './github-auth-data/impl/github-auth-data-service';
import { IGithubPullRequestDataService } from './github-pull-request-data/github-pull-request-data.interface';
import { GithubPullRequestDataService } from './github-pull-request-data/impl/github-pull-request-data-service';
import { IGithubRepoDataService } from './github-repo-data/github-repo-data.interface';
import { GithubRepoDataService } from './github-repo-data/impl/github-repo-data-service';
import { MemoryDataService } from './memory-data/impl/memory-data-service';
import { IMemoryDataService } from './memory-data/memory-data.interface';
import { PreferencesDataService } from './preferences-data/impl/preferences-data-service';
import { IPreferencesDataService } from './preferences-data/preferences-data.interface';
import { ProviderDataService } from './provider-data/impl/provider-data-service';
import { IProviderDataService } from './provider-data/provider-data.interface';
import { PullRequestPresentationDataService } from './pull-request-presentation-data/impl/pull-request-presentation-data-service';
import { IPullRequestPresentationDataService } from './pull-request-presentation-data/pull-request-presentation-data.interface';
import { SkillDataService } from './skill-data/impl/skill-data-service';
import { ISkillDataService } from './skill-data/skill-data.interface';

type RequiredServices =
  | 'instantiation'
  | 'daemonTransportService'
  | 'daemonStreamService'
  | 'appStorageService';
type DataServices = (typeof dataServiceIds)[number]['name'];
type DataRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | DataServices, DataServices>
>;

export const configureDataServices: DataRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      // new:service:register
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
