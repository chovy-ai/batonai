import type { Provider, ProviderModel, ProviderRuntime } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IProviderCatalogModel } from '../agent.interface';
import { LoadModel } from './load-model';

export class ProviderCatalogModel implements IProviderCatalogModel {
  providers: readonly ProviderRuntime[] = [];
  hostname = '';
  readonly providerLoad = new LoadModel();
  readonly hostnameLoad = new LoadModel();
  readonly models = new Map<Provider, readonly ProviderModel[]>();
  readonly modelLoads = new Map<Provider, LoadModel>();

  constructor() {
    makeAutoObservable(this, {
      providers: observable.ref,
      providerLoad: false,
      hostnameLoad: false,
      models: observable.shallow,
      modelLoads: observable.shallow,
    });
  }
}
