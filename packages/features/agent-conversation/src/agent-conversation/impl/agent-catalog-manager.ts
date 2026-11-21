import { Disposable } from '@batonai/bedrock/dispose';
import { IAgentDataService, type Provider } from '@batonai/data-service';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { AgentCatalogModel } from './agent-catalog-model';

export class AgentCatalogManager extends Disposable {
  static readonly deps = [IAgentDataService] as const;
  readonly model = new AgentCatalogModel();

  constructor(private readonly data: IAgentDataService) {
    super();
  }

  async loadAgents(): Promise<void> {
    if (this.model.agentsStatus === 'loading' || this.model.agentsStatus === 'ready') {
      return;
    }
    runInAction(() => {
      this.model.agentsStatus = 'loading';
      this.model.agentsError = undefined;
    });
    try {
      const agents = await this.data.listAgents();
      runInAction(() => {
        this.model.agents = agents;
        this.model.agentsStatus = 'ready';
      });
    } catch (error) {
      runInAction(() => {
        this.model.agentsError = describeError(error);
        this.model.agentsStatus = 'error';
      });
    }
  }

  async loadModels(provider: Provider): Promise<void> {
    const status = this.model.modelStatuses.get(provider);
    if (status === 'loading' || status === 'ready') {
      return;
    }
    runInAction(() => {
      this.model.modelStatuses.set(provider, 'loading');
      this.model.modelErrors.delete(provider);
    });
    try {
      const models = await this.data.listModels(provider);
      runInAction(() => {
        this.model.models.set(provider, models);
        this.model.modelStatuses.set(provider, 'ready');
      });
    } catch (error) {
      runInAction(() => {
        this.model.modelErrors.set(provider, describeError(error));
        this.model.modelStatuses.set(provider, 'error');
      });
    }
  }
}
