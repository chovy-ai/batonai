import type { ProviderMcpServer } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { AgentError, IRuntimeMcpModel, LoadStatus } from '../agent.interface';

export class RuntimeMcpModel implements IRuntimeMcpModel {
  servers: readonly ProviderMcpServer[] = [];
  status: LoadStatus = 'idle';
  error: AgentError | undefined = undefined;

  constructor() {
    makeAutoObservable(this, { servers: observable.ref, error: observable.ref });
  }
}
