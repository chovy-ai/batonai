import type { Skill } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { AgentError, ISkillModel, LoadStatus } from '../agent.interface';

export const mainSkillFile = 'SKILL.md';
export function skillFiles(skill: Skill): Map<string, string> {
  return new Map([
    [mainSkillFile, skill.content],
    ...skill.files.map(({ path, content }) => [path, content] as const),
  ]);
}

export class SkillModel implements ISkillModel {
  skill: Skill | undefined = undefined;
  status: LoadStatus = 'loading';
  error: AgentError | undefined = undefined;
  readonly files = new Map<string, string>();
  saving = false;

  constructor() {
    makeAutoObservable(this, {
      skill: observable.ref,
      error: observable.ref,
      files: observable.shallow,
    });
  }

  get added(): ReadonlySet<string> {
    const baseline = this.baseline;
    return new Set([...this.files.keys()].filter((path) => !baseline.has(path)));
  }

  get removed(): ReadonlySet<string> {
    return new Set([...this.baseline.keys()].filter((path) => !this.files.has(path)));
  }

  get dirtyCount(): number {
    const baseline = this.baseline;
    return (
      this.removed.size +
      [...this.files].filter(([path, content]) => baseline.get(path) !== content).length
    );
  }

  get baseline(): ReadonlyMap<string, string> {
    return this.skill ? skillFiles(this.skill) : new Map();
  }
}
