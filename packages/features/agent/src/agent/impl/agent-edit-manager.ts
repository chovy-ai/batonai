import { IInstantiationService } from '@batonai/bedrock/di';
import {
  Disposable,
  DisposableStore,
  type IDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import {
  type Agent,
  type AgentInput,
  IAgentDataService,
  ISkillDataService,
} from '@batonai/data-service';
import { StatusCode } from '@batonai/infra';
import { runInAction } from 'mobx';
import type { AgentAutosaveInput, AgentEditValues, McpServerEdit } from '../agent.interface';
import { AgentEditModel } from './agent-edit-model';
import { AgentInputError, agentError, agentFailure, type ReportError } from './agent-error';
import type { AgentListManager } from './agent-list-manager';
import { AutosaveManager } from './autosave-manager';
import type { EditDraftModel } from './edit-draft-model';
import { agentCoreMessages } from './i18n';

type EditField = keyof AgentEditValues;
interface Editor {
  readonly model: AgentEditModel;
  readonly autosave: AutosaveManager;
  readonly store: DisposableStore;
  holds: number;
}

export class AgentEditManager extends Disposable {
  static readonly deps = [IInstantiationService, IAgentDataService, ISkillDataService] as const;
  private readonly editors = new Map<string, Editor>();
  private readonly editorStores = this._register(new DisposableStore());

  constructor(
    private readonly agents: AgentListManager,
    private readonly report: ReportError,
    private readonly didAutosave: (agentId: string) => void,
    private readonly instantiation: IInstantiationService,
    private readonly data: IAgentDataService,
    private readonly skills: ISkillDataService,
  ) {
    super();
  }

  open(agentId: string): IDisposable {
    const editor = this.editors.get(agentId) ?? this.create(agentId);
    editor.holds += 1;
    return makeSafeDisposable(() => {
      editor.holds -= 1;
      if (!editor.holds) {
        void editor.autosave.finish().then(() => {
          if (!editor.holds && this.editors.get(agentId) === editor) {
            this.editors.delete(agentId);
            this.editorStores.delete(editor.store);
            this._store.delete(editor.autosave);
          }
        });
      }
    });
  }

  get(agentId: string): Editor | undefined {
    return this.editors.get(agentId);
  }

  update(agentId: string, input: AgentAutosaveInput, quiet = false): void {
    const editor = this.editors.get(agentId);
    if (editor) {
      editor.autosave.update(input, quiet);
      return;
    }
    try {
      this.agents.requireEditable(agentId);
    } catch (cause) {
      this.commandFailed(agentId, cause);
    }
  }

  setDraft<K extends EditField>(agentId: string, field: K, value: AgentEditValues[K]): void {
    const draft = this.draft(agentId, field);
    try {
      const agent = this.agents.requireEditable(agentId);
      if (!draft) {
        return;
      }
      if (!agent) {
        throw agentFailure(StatusCode.agentNotFound);
      }
      runInAction(() => {
        if (draft.value === undefined) {
          draft.base = this.baseValue(agent, field, value);
        }
        draft.value = value;
        draft.error = undefined;
      });
    } catch (cause) {
      if (draft) {
        this.fail(agentId, draft, cause);
      } else {
        this.commandFailed(agentId, cause);
      }
    }
  }

  discard(agentId: string, field: EditField): void {
    const draft = this.draft(agentId, field);
    if (draft && !draft.saving) {
      runInAction(() => {
        draft.value = undefined;
        draft.base = undefined;
        draft.error = undefined;
      });
    }
  }

  async save<K extends EditField>(agentId: string, field: K): Promise<void> {
    const draft = this.draft(agentId, field);
    try {
      this.agents.requireEditable(agentId);
    } catch (cause) {
      if (draft) {
        this.fail(agentId, draft, cause);
      } else {
        this.commandFailed(agentId, cause);
      }
      throw cause;
    }
    const value = draft?.value;
    if (!draft?.dirty || draft.saving || value === undefined) {
      return;
    }
    runInAction(() => {
      draft.saving = true;
      draft.error = undefined;
    });
    try {
      await this.agents.write(agentId, (agent) =>
        this.data.updateAgent(agentId, this.patch(agent, field, value)),
      );
      runInAction(() => this.acceptDraft(field, draft, value));
    } catch (cause) {
      this.fail(agentId, draft, cause);
      throw cause;
    } finally {
      runInAction(() => {
        draft.saving = false;
      });
    }
  }

  removeMcpServer(agentId: string, name: string): Promise<void> {
    return this.agents.write(agentId, (agent) => {
      const servers = { ...agent.mcpConfig?.mcpServers };
      delete servers[name];
      return this.data.updateAgent(agentId, { mcpConfig: { mcpServers: servers } });
    });
  }

  saveAvatar(agentId: string, resolve: () => Promise<string>): Promise<void> {
    return this.agents.write(agentId, async () =>
      this.data.updateAgent(agentId, { avatar: await resolve() }),
    );
  }

  addSkill(agentId: string, skillId: string): Promise<void> {
    return this.agents.write(
      agentId,
      async (current) => {
        const ids = current.skills.map((skill) => skill.skillId);
        if (!ids.includes(skillId)) {
          return this.skills.setAgentSkills(agentId, [...ids, skillId]);
        }
        return current;
      },
      true,
    );
  }

  commandFailed(agentId: string, cause: unknown): void {
    const model = this.editors.get(agentId)?.model;
    if (model) {
      this.fail(agentId, model, cause);
    } else {
      this.report({ agentId, error: agentError(cause) });
    }
  }

  private create(agentId: string): Editor {
    const model = new AgentEditModel();
    const store = this.editorStores.add(new DisposableStore());
    const autosave = this._register(
      this.instantiation.createInstance(
        AutosaveManager,
        agentId,
        model.autosave,
        this.agents,
        this.report,
        this.didAutosave,
      ),
    );
    const editor = { model, store, autosave, holds: 0 };
    this.editors.set(agentId, editor);
    const request = new AbortController();
    store.add(makeSafeDisposable(() => request.abort()));
    void this.load(agentId, model, request.signal);
    return editor;
  }

  private async load(agentId: string, model: AgentEditModel, signal: AbortSignal): Promise<void> {
    try {
      await this.agents.read(agentId, signal);
      if (!signal.aborted) {
        runInAction(() => {
          model.status = 'ready';
        });
      }
    } catch (cause) {
      if (!signal.aborted) {
        runInAction(() => {
          model.status = 'error';
        });
        this.fail(agentId, model, cause);
      }
    }
  }

  private draft<K extends EditField>(
    agentId: string,
    field: K,
  ): EditDraftModel<AgentEditValues[K]> | undefined {
    const model = this.editors.get(agentId)?.model;
    const fields: { [Key in EditField]: EditDraftModel<AgentEditValues[Key]> } | undefined = model;
    return fields?.[field];
  }

  private acceptDraft<K extends EditField>(
    field: K,
    draft: EditDraftModel<AgentEditValues[K]>,
    value: AgentEditValues[K],
  ): void {
    if (draft.value === value) {
      draft.value = undefined;
      draft.base = undefined;
      return;
    }
    draft.base = value;
    if (field === 'mcpServer' && draft.value !== undefined) {
      const current = draft.value as McpServerEdit;
      const saved = value as McpServerEdit;
      const mcp = draft as EditDraftModel<McpServerEdit>;
      mcp.base = { ...saved, originalName: saved.name };
      mcp.value = { ...current, originalName: saved.name };
    }
  }

  private baseValue<K extends EditField>(
    agent: Agent,
    field: K,
    value: AgentEditValues[K],
  ): AgentEditValues[K] | undefined {
    const edit = field === 'mcpServer' ? (value as McpServerEdit) : undefined;
    const originalName = edit?.originalName;
    const server =
      originalName === undefined ? undefined : agent.mcpConfig?.mcpServers[originalName];
    const fields: { [Key in EditField]: AgentEditValues[Key] | undefined } = {
      instructions: agent.instructions,
      customEnv: agent.customEnv,
      customArgs: agent.customArgs,
      mcpServer: originalName && server ? { originalName, name: originalName, server } : undefined,
    };
    return fields[field];
  }

  private patch<K extends EditField>(
    agent: Agent,
    field: K,
    value: AgentEditValues[K],
  ): AgentInput {
    if (field !== 'mcpServer') {
      return { [field]: value };
    }
    const { originalName, name, server } = value as McpServerEdit;
    const servers = { ...agent.mcpConfig?.mcpServers };
    if (!name.trim() || (name !== originalName && Object.hasOwn(servers, name))) {
      throw new AgentInputError(agentCoreMessages.t('errorInvalidMcpName'));
    }
    if (originalName !== undefined) {
      delete servers[originalName];
    }
    return { mcpConfig: { mcpServers: { ...servers, [name]: server } } };
  }

  private fail(
    agentId: string,
    model: { error: ReturnType<typeof agentError> | undefined },
    cause: unknown,
  ): void {
    const error = agentError(cause);
    runInAction(() => {
      model.error = error;
    });
    this.report({ agentId, error });
  }
}
