import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IAgentConversationDataService } from './agent-conversation-data/agent-conversation-data.interface';
import { AgentConversationDataService } from './agent-conversation-data/impl/agent-conversation-data-service';
import { IConversationDraftDataService } from './conversation-draft-data/conversation-draft-data.interface';
import { ConversationDraftDataService } from './conversation-draft-data/impl/conversation-draft-data-service';
import { IConversationPresentationDataService } from './conversation-presentation-data/conversation-presentation-data.interface';
import { ConversationPresentationDataService } from './conversation-presentation-data/impl/conversation-presentation-data-service';
import { IDelegationDataService } from './delegation-data/delegation-data.interface';
import { DelegationDataService } from './delegation-data/impl/delegation-data-service';
import { IFileDataService } from './file-data/file-data.interface';
import { FileDataService } from './file-data/impl/file-data-service';
import { ProviderDataService } from './provider-data/impl/provider-data-service';
import { IProviderDataService } from './provider-data/provider-data.interface';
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
      .register(IDelegationDataService, DelegationDataService)
      .register(ISkillDataService, SkillDataService)
      .register(IConversationPresentationDataService, ConversationPresentationDataService)
      .register(IConversationDraftDataService, ConversationDraftDataService)
      .register(IFileDataService, FileDataService)
      .register(IProviderDataService, ProviderDataService)
      .register(IAgentConversationDataService, AgentConversationDataService),
);

export const dataServiceIds = [
  // new:service:ids
  IDelegationDataService,
  ISkillDataService,
  IConversationPresentationDataService,
  IConversationDraftDataService,
  IFileDataService,
  IProviderDataService,
  IAgentConversationDataService,
] as const;
