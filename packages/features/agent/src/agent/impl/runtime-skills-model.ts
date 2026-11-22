import type { RuntimeSkill } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { AgentError, IRuntimeSkillsModel, LoadStatus } from '../agent.interface';

export class RuntimeSkillsModel implements IRuntimeSkillsModel {
  skills: readonly RuntimeSkill[] = [];
  status: LoadStatus = 'idle';
  error: AgentError | undefined = undefined;

  constructor() {
    makeAutoObservable(this, { skills: observable.ref, error: observable.ref });
  }
}
