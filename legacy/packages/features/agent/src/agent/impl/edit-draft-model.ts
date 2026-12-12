import { comparer, makeAutoObservable, observable } from 'mobx';
import type { AgentError, IEditDraftModel } from '../agent.interface';

export class EditDraftModel<Value> implements IEditDraftModel {
  base: Value | undefined = undefined;
  value: Value | undefined = undefined;
  saving = false;
  error: AgentError | undefined = undefined;

  constructor() {
    makeAutoObservable(this, {
      base: observable.ref,
      value: observable.ref,
      error: observable.ref,
    });
  }

  get dirty(): boolean {
    return !comparer.structural(this.value, this.base);
  }
}
