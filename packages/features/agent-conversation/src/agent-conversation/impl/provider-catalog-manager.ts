import { Disposable } from '@batonai/bedrock/dispose';
import { IProviderDataService, type Provider } from '@batonai/data-service';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import { ProviderCatalogModel } from './provider-catalog-model';

export class ProviderCatalogManager extends Disposable {
  static readonly deps = [IProviderDataService] as const;
  readonly model = new ProviderCatalogModel();

  constructor(private readonly data: IProviderDataService) {
    super();
  }

  async loadProviders(): Promise<void> {
    if (this.model.providersStatus === 'loading' || this.model.providersStatus === 'ready') {
      return;
    }
    runInAction(() => {
      this.model.providersStatus = 'loading';
      this.model.providersError = undefined;
    });
    try {
      const providers = await this.data.listProviders();
      runInAction(() => {
        this.model.providers = providers;
        this.model.providersStatus = 'ready';
      });
    } catch (error) {
      runInAction(() => {
        this.model.providersError = describeError(error);
        this.model.providersStatus = 'error';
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
