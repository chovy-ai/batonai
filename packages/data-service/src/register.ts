import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { IAgentConversationDataService } from './agent-conversation-data/agent-conversation-data.interface';
import { AgentConversationDataService } from './agent-conversation-data/impl/agent-conversation-data-service';
import { IDaemonInfoDataService } from './daemon-info-data/daemon-info-data.interface';
import { DaemonInfoDataService } from './daemon-info-data/impl/daemon-info-data-service';
import { IFileDataService } from './file-data/file-data.interface';
import { FileDataService } from './file-data/impl/file-data-service';
import { ProviderDataService } from './provider-data/impl/provider-data-service';
import { IProviderDataService } from './provider-data/provider-data.interface';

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
      .register(IProviderDataService, ProviderDataService)
      .register(IAgentConversationDataService, AgentConversationDataService)
      .register(IDaemonInfoDataService, DaemonInfoDataService),
);

export const dataServiceIds = [
  IDaemonInfoDataService,
  // new:service:ids
  IFileDataService,
  IProviderDataService,
  IAgentConversationDataService,
] as const;
