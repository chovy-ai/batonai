import type { Agent, AgentModel, Provider } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  ConversationError,
  IAgentCatalogModel,
  LoadState,
} from '../agent-conversation.interface';

export class AgentCatalogModel implements IAgentCatalogModel {
  agents: Agent[] = [];
  models = new Map<Provider, AgentModel[]>();
  agentsStatus: LoadState = 'idle';
  modelStatuses = new Map<Provider, LoadState>();
  agentsError?: ConversationError;
  modelErrors = new Map<Provider, ConversationError>();

  constructor() {
    makeAutoObservable(this, {
      agents: observable.ref,
      models: observable.shallow,
      modelStatuses: observable.shallow,
      agentsError: observable.ref,
      modelErrors: observable.shallow,
    });
  }
}
