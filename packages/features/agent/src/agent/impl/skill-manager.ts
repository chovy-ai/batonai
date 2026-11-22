import { Disposable, type IDisposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { ISkillDataService, type Skill } from '@batonai/data-service';
import { StatusCode } from '@batonai/infra';
import { runInAction } from 'mobx';
import { type AgentError, mainSkillFile } from '../agent.interface';
import { agentError, agentFailure, type ReportError } from './agent-error';
import { validSkillPath } from './agent-validation';
import type { SkillListModel } from './skill-list-model';
import { SkillModel, skillFiles } from './skill-model';

interface SkillEditor {
  readonly model: SkillModel;
  readonly request: AbortController;
  holds: number;
}

export class SkillManager extends Disposable {
  static readonly deps = [ISkillDataService] as const;
  private request: AbortController | undefined;
  private readonly editors = new Map<string, SkillEditor>();

  constructor(
    readonly model: SkillListModel,
    private readonly report: ReportError,
    private readonly data: ISkillDataService,
  ) {
    super();
    this._register(
      makeSafeDisposable(() => {
        this.request?.abort();
        for (const editor of this.editors.values()) {
          editor.request.abort();
        }
      }),
    );
  }

  async refresh(): Promise<void> {
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    const before = new Map(this.model.skills);
    runInAction(() => {
      this.model.status = 'loading';
      this.model.error = undefined;
    });
    try {
      const list = await this.data.listSkills(request.signal);
      if (!request.signal.aborted) {
        runInAction(() => {
          const incoming = new Set(list.map((item) => item.skill.skillId));
          for (const [id, prior] of before) {
            if (!incoming.has(id) && this.model.skills.get(id) === prior) {
              this.model.skills.delete(id);
            }
          }
          for (const item of list) {
            const id = item.skill.skillId;
            const current = this.model.skills.get(id);
            if (current === before.get(id)) {
              this.model.skills.set(id, item);
            } else if (current) {
              this.model.skills.set(id, { ...item, skill: current.skill });
            }
          }
          this.model.status = 'ready';
        });
      }
    } catch (cause) {
      if (!request.signal.aborted) {
        runInAction(() => {
          this.model.status = 'error';
        });
        this.fail(this.model, cause);
      }
    }
  }

  get(skillId: string): SkillModel | undefined {
    return this.editors.get(skillId)?.model;
  }

  open(skillId: string): IDisposable {
    const editor = this.editors.get(skillId) ?? this.createEditor(skillId);
    editor.holds += 1;
    return makeSafeDisposable(() => {
      editor.holds -= 1;
      if (!editor.holds) {
        editor.request.abort();
        this.editors.delete(skillId);
      }
    });
  }

  async create(name: string, description: string): Promise<string> {
    try {
      if (!/^[a-z0-9-]{1,64}$/.test(name)) {
        throw agentFailure(StatusCode.invalidSkillName);
      }
      if ([...this.model.skills.values()].some(({ skill }) => skill.name === name)) {
        throw agentFailure(StatusCode.skillNameUsed);
      }
      const skill = await this.data.createSkill(name, description);
      runInAction(() => {
        this.model.skills.set(skill.skillId, { skill, agents: [] });
      });
      await this.refresh();
      return skill.skillId;
    } catch (cause) {
      this.fail(this.model, cause);
      throw cause;
    }
  }

  selectFile(skillId: string, path?: string): void {
    const model = this.get(skillId);
    if (model && (path === undefined || model.files.has(path))) {
      runInAction(() => {
        model.activePath = path;
      });
    }
  }

  addFile(skillId: string, path: string): void {
    const model = this.get(skillId);
    if (!model?.skill) {
      return;
    }
    if (!validSkillPath(path, model.files.keys())) {
      this.fail(model, agentFailure(StatusCode.invalidSkillPath), skillId);
      return;
    }
    runInAction(() => {
      model.files.set(path, '');
      model.activePath = path;
      model.error = undefined;
    });
  }

  editFile(skillId: string, path: string, content: string): void {
    const model = this.get(skillId);
    if (model?.files.has(path)) {
      runInAction(() => {
        model.files.set(path, content);
      });
    }
  }

  removeFile(skillId: string, path: string): void {
    const model = this.get(skillId);
    if (model && path !== mainSkillFile) {
      runInAction(() => {
        model.files.delete(path);
        if (path === model.activePath) {
          model.activePath = mainSkillFile;
        }
      });
    }
  }

  discard(skillId: string): void {
    const model = this.get(skillId);
    if (model?.skill && !model.saving) {
      runInAction(() => {
        this.replaceFiles(model, model.skill);
        model.activePath = model.selectedFile;
        model.error = undefined;
      });
    }
  }

  async save(skillId: string): Promise<void> {
    const model = this.get(skillId);
    if (!model?.skill || !model.dirtyCount || model.saving) {
      return;
    }
    const submitted = new Map(model.files);
    runInAction(() => {
      model.saving = true;
      model.error = undefined;
    });
    try {
      const files = [...submitted]
        .filter(([path]) => path !== mainSkillFile)
        .map(([path, content]) => ({ path, content }));
      const saved = await this.data.updateSkill(skillId, {
        content: submitted.get(mainSkillFile),
        files,
      });
      runInAction(() => {
        model.skill = saved;
        const current = new Map(model.files);
        this.replaceFiles(model, saved);
        for (const path of new Set([...submitted.keys(), ...current.keys()])) {
          if (submitted.get(path) !== current.get(path)) {
            const value = current.get(path);
            if (value === undefined) {
              model.files.delete(path);
            } else {
              model.files.set(path, value);
            }
          }
        }
        const listed = this.model.skills.get(skillId);
        if (listed) {
          this.model.skills.set(skillId, { ...listed, skill: saved });
        }
      });
    } catch (cause) {
      this.fail(model, cause, skillId);
      throw cause;
    } finally {
      runInAction(() => {
        model.saving = false;
      });
    }
  }

  async delete(skillId: string): Promise<void> {
    const model = this.get(skillId);
    try {
      if (model?.saving) {
        throw agentFailure(StatusCode.agentSessionBusy);
      }
      await this.data.deleteSkill(skillId);
      runInAction(() => {
        this.model.skills.delete(skillId);
        if (model) {
          this.replaceFiles(model, undefined);
          model.skill = undefined;
          model.activePath = undefined;
          model.status = 'idle';
        }
      });
      await this.refresh();
    } catch (cause) {
      this.fail(model ?? this.model, cause, skillId);
      throw cause;
    }
  }

  private createEditor(skillId: string): SkillEditor {
    const request = new AbortController();
    const model = new SkillModel();
    const editor = { request, model, holds: 0 };
    this.editors.set(skillId, editor);
    void this.loadEditor(skillId, model, request.signal);
    if (this.model.status === 'idle') {
      void this.refresh();
    }
    return editor;
  }

  private async loadEditor(skillId: string, model: SkillModel, signal: AbortSignal): Promise<void> {
    try {
      const skill = await this.data.getSkill(skillId, signal);
      if (!signal.aborted && model.status === 'loading') {
        runInAction(() => {
          model.skill = skill;
          model.status = 'ready';
          this.replaceFiles(model, skill);
        });
      }
    } catch (cause) {
      if (!signal.aborted && model.status === 'loading') {
        runInAction(() => {
          model.status = 'error';
        });
        this.fail(model, cause, skillId);
      }
    }
  }

  private replaceFiles(model: SkillModel, skill?: Skill): void {
    model.files.clear();
    if (skill) {
      for (const [path, content] of skillFiles(skill)) {
        model.files.set(path, content);
      }
    }
  }

  private fail(model: { error: AgentError | undefined }, cause: unknown, skillId?: string): void {
    const error = agentError(cause);
    runInAction(() => {
      model.error = error;
    });
    this.report({ skillId, error });
  }
}
