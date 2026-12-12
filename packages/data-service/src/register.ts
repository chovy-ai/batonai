import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IAgentConversationDataService } from './agent-conversation-data/agent-conversation-data.interface';
import { AgentConversationDataService } from './agent-conversation-data/impl/agent-conversation-data-service';
import { IAgentDataService } from './agent-data/agent-data.interface';
import { AgentDataService } from './agent-data/impl/agent-data-service';
import { IAgentDraftDataService } from './agent-draft-data/agent-draft-data.interface';
import { AgentDraftDataService } from './agent-draft-data/impl/agent-draft-data-service';
import { IAgentMemoryDataService } from './agent-memory-data/agent-memory-data.interface';
import { AgentMemoryDataService } from './agent-memory-data/impl/agent-memory-data-service';
import { IAgentPresentationDataService } from './agent-presentation-data/agent-presentation-data.interface';
import { AgentPresentationDataService } from './agent-presentation-data/impl/agent-presentation-data-service';
import { IAgentSessionDataService } from './agent-session-data/agent-session-data.interface';
import { AgentSessionDataService } from './agent-session-data/impl/agent-session-data-service';
import { IConversationDraftDataService } from './conversation-draft-data/conversation-draft-data.interface';
import { ConversationDraftDataService } from './conversation-draft-data/impl/conversation-draft-data-service';
import { IConversationPresentationDataService } from './conversation-presentation-data/conversation-presentation-data.interface';
import { ConversationPresentationDataService } from './conversation-presentation-data/impl/conversation-presentation-data-service';
import { IDaemonInfoDataService } from './daemon-info-data/daemon-info-data.interface';
import { DaemonInfoDataService } from './daemon-info-data/impl/daemon-info-data-service';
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
import { ProviderDataService } from './provider-data/impl/provider-data-service';
import { IProviderDataService } from './provider-data/provider-data.interface';
import { PullRequestPresentationDataService } from './pull-request-presentation-data/impl/pull-request-presentation-data-service';
import { IPullRequestPresentationDataService } from './pull-request-presentation-data/pull-request-presentation-data.interface';
import { SessionDraftDataService } from './session-draft-data/impl/session-draft-data-service';
import { ISessionDraftDataService } from './session-draft-data/session-draft-data.interface';
import { SkillDataService } from './skill-data/impl/skill-data-service';
import { ISkillDataService } from './skill-data/skill-data.interface';
import { TaskBoardDataService } from './task-board-data/impl/task-board-data-service';
import { ITaskBoardDataService } from './task-board-data/task-board-data.interface';
import { TaskBoardPresentationDataService } from './task-board-presentation-data/impl/task-board-presentation-data-service';
import { ITaskBoardPresentationDataService } from './task-board-presentation-data/task-board-presentation-data.interface';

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
      .register(ISessionDraftDataService, SessionDraftDataService)
      .register(IAgentSessionDataService, AgentSessionDataService)
      .register(IDelegationDataService, DelegationDataService)
      .register(IAgentDraftDataService, AgentDraftDataService)
      .register(IAgentPresentationDataService, AgentPresentationDataService)
      .register(IAgentMemoryDataService, AgentMemoryDataService)
      .register(ISkillDataService, SkillDataService)
      .register(IAgentDataService, AgentDataService)
      .register(IConversationPresentationDataService, ConversationPresentationDataService)
      .register(IConversationDraftDataService, ConversationDraftDataService)
      .register(IFileDataService, FileDataService)
      .register(IGithubAuthDataService, GithubAuthDataService)
      .register(IGithubRepoDataService, GithubRepoDataService)
      .register(IGithubPullRequestDataService, GithubPullRequestDataService)
      .register(IPullRequestPresentationDataService, PullRequestPresentationDataService)
      .register(IProviderDataService, ProviderDataService)
      .register(IAgentConversationDataService, AgentConversationDataService)
      .register(ITaskBoardDataService, TaskBoardDataService)
      .register(ITaskBoardPresentationDataService, TaskBoardPresentationDataService)
      .register(IDaemonInfoDataService, DaemonInfoDataService),
);

export const dataServiceIds = [
  IDaemonInfoDataService,
  // new:service:ids
  ISessionDraftDataService,
  IAgentSessionDataService,
  IDelegationDataService,
  IAgentDraftDataService,
  IAgentPresentationDataService,
  IAgentMemoryDataService,
  ISkillDataService,
  IAgentDataService,
  IConversationPresentationDataService,
  IConversationDraftDataService,
  IFileDataService,
  IGithubAuthDataService,
  IGithubRepoDataService,
  IGithubPullRequestDataService,
  IPullRequestPresentationDataService,
  IProviderDataService,
  IAgentConversationDataService,
  ITaskBoardDataService,
  ITaskBoardPresentationDataService,
] as const;
