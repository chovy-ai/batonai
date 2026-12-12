import { makeAutoObservable, observable } from 'mobx';
import type {
  AgentAutosaveInput,
  AgentError,
  AgentInputErrors,
  IAutosaveModel,
} from '../agent.interface';

export class AutosaveModel implements IAutosaveModel {
  input: AgentAutosaveInput = {};
  saving = false;
  pending = false;
  errors: AgentInputErrors = {};
  error: AgentError | undefined = undefined;

  constructor() {
    makeAutoObservable(this, {
      input: observable.ref,
      errors: observable.ref,
      error: observable.ref,
    });
  }
}
