import type { Skill } from '@batonai/data-service';
import { computed, makeAutoObservable, observable } from 'mobx';
import {
  type AgentError,
  type ISkillModel,
  type LoadStatus,
  mainSkillFile,
} from '../agent.interface';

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
  activePath: string | undefined = undefined;

  constructor() {
    makeAutoObservable(this, {
      skill: observable.ref,
      error: observable.ref,
      files: observable.shallow,
      attachmentPaths: computed.struct,
    });
  }

  get selectedFile(): string | undefined {
    if (this.activePath === undefined) {
      return undefined;
    }
    return this.files.has(this.activePath) ? this.activePath : mainSkillFile;
  }

  get attachmentPaths(): readonly string[] {
    return Array.from(this.files.keys()).filter((path) => path !== mainSkillFile);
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
