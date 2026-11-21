import type { Provider, ProviderModel, ProviderRuntime } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  ConversationError,
  IProviderCatalogModel,
  LoadState,
} from '../agent-conversation.interface';

export class ProviderCatalogModel implements IProviderCatalogModel {
  providers: ProviderRuntime[] = [];
  models = new Map<Provider, ProviderModel[]>();
  providersStatus: LoadState = 'idle';
  modelStatuses = new Map<Provider, LoadState>();
  providersError?: ConversationError;
  modelErrors = new Map<Provider, ConversationError>();

  constructor() {
    makeAutoObservable(this, {
      providers: observable.ref,
      models: observable.shallow,
      modelStatuses: observable.shallow,
      providersError: observable.ref,
      modelErrors: observable.shallow,
    });
  }
}
