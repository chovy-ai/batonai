import { makeAutoObservable, observable } from 'mobx';
import type { AgentError, ILoadModel, LoadStatus } from '../agent.interface';

export class LoadModel implements ILoadModel {
  status: LoadStatus = 'idle';
  error: AgentError | undefined = undefined;
  constructor() {
    makeAutoObservable(this, { error: observable.ref });
  }
}
