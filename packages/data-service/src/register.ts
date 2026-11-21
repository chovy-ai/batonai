import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IAgentConversationDataService } from './agent-conversation-data/agent-conversation-data.interface';
import { AgentConversationDataService } from './agent-conversation-data/impl/agent-conversation-data-service';
import { IAgentDataService } from './agent-data/agent-data.interface';
import { AgentDataService } from './agent-data/impl/agent-data-service';
import { IDaemonInfoDataService } from './daemon-info-data/daemon-info-data.interface';
import { DaemonInfoDataService } from './daemon-info-data/impl/daemon-info-data-service';
import { IFileDataService } from './file-data/file-data.interface';
import { FileDataService } from './file-data/impl/file-data-service';

type RequiredServices = 'instantiation' | 'daemonTransportService' | 'daemonStreamService';
type DataServices = (typeof dataServiceIds)[number]['name'];
type DataRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | DataServices, DataServices>
>;

export const configureDataServices: DataRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      // new:service:register
      .register(IFileDataService, FileDataService)
      .register(IAgentDataService, AgentDataService)
      .register(IAgentConversationDataService, AgentConversationDataService)
      .register(IDaemonInfoDataService, DaemonInfoDataService),
);

export const dataServiceIds = [
  IDaemonInfoDataService,
  // new:service:ids
  IFileDataService,
  IAgentDataService,
  IAgentConversationDataService,
] as const;
