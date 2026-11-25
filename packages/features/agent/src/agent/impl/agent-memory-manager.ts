import { Disposable, type IDisposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { IAgentMemoryDataService } from '@batonai/data-service';
import { StatusCode } from '@batonai/infra';
import { runInAction } from 'mobx';
import type { AgentError, MemorySelection } from '../agent.interface';
import { AgentInputError, agentError, type ReportError } from './agent-error';
import type { AgentListManager } from './agent-list-manager';
import { AgentMemoryModel } from './agent-memory-model';
import { agentCoreMessages } from './i18n';

interface MemoryEditor {
  readonly model: AgentMemoryModel;
  holds: number;
  list?: AbortController;
  selection?: AbortController;
  search?: AbortController;
}

export class AgentMemoryManager extends Disposable {
  static readonly deps = [IAgentMemoryDataService] as const;
  private readonly editors = new Map<string, MemoryEditor>();

  constructor(
    private readonly agents: AgentListManager,
    private readonly report: ReportError,
    private readonly data: IAgentMemoryDataService,
  ) {
    super();
    this._register(
      makeSafeDisposable(() => {
        for (const editor of this.editors.values()) {
          this.cancel(editor);
        }
      }),
    );
  }

  get(agentId: string): AgentMemoryModel | undefined {
    return this.editors.get(agentId)?.model;
  }

  open(agentId: string, load = true): IDisposable {
    const editor = this.editors.get(agentId) ?? { model: new AgentMemoryModel(), holds: 0 };
    this.editors.set(agentId, editor);
    editor.holds += 1;
    if (load && editor.model.status === 'idle') {
      void this.refresh(agentId, editor);
    }
    return makeSafeDisposable(() => {
      editor.holds -= 1;
      if (!editor.holds) {
        this.cancel(editor);
        this.editors.delete(agentId);
      }
    });
  }

  async select(agentId: string, selection: MemorySelection, reload = false): Promise<void> {
    const editor = this.editors.get(agentId);
    if (!editor) {
      return;
    }
    editor.selection?.abort();
    const request = new AbortController();
    editor.selection = request;
    const { model } = editor;
    runInAction(() => {
      model.selected = selection;
      if (!reload) {
        model.selectedEntry = undefined;
        model.document = '';
        model.conflict = false;
      }
      model.selectionLoad.error = undefined;
      model.selectionLoad.status = selection.kind === 'index' ? 'ready' : 'loading';
    });
    if (selection.kind === 'index') {
      return;
    }
    try {
      const entry = await (selection.kind === 'entry'
        ? this.data.readMemory(agentId, selection.path, request.signal)
        : this.data.readTrash(agentId, selection.trashPath, request.signal));
      if (!request.signal.aborted) {
        runInAction(() => {
          model.selectedEntry = entry;
          model.document = entry.document;
          model.conflict = false;
          model.selectionLoad.status = 'ready';
        });
      }
    } catch (cause) {
      if (!request.signal.aborted) {
        runInAction(() => {
          model.selectionLoad.status = 'error';
        });
        this.fail(agentId, model.selectionLoad, cause);
      }
    }
  }

  refreshOnOpen(agentId: string): Promise<void> {
    const editor = this.editors.get(agentId);
    if (editor?.model.dirty || editor?.model.saving) {
      return this.refresh(agentId, editor);
    }
    return this.reload(agentId);
  }

  reload(agentId: string): Promise<void> {
    const editor = this.editors.get(agentId);
    if (!editor) {
      return Promise.resolve();
    }
    const selection = editor.model.selected;
    return selection.kind === 'index'
      ? this.refresh(agentId, editor)
      : Promise.all([this.refresh(agentId, editor), this.select(agentId, selection, true)]).then(
          () => undefined,
        );
  }

  setDocument(agentId: string, document: string): void {
    const model = this.get(agentId);
    if (!model?.baseUpdatedAt) {
      return;
    }
    try {
      this.agents.requireEditable(agentId);
      runInAction(() => {
        model.document = document;
      });
    } catch (cause) {
      this.fail(agentId, model.selectionLoad, cause);
    }
  }

  discardDocument(agentId: string): void {
    const model = this.get(agentId);
    if (model?.selectedEntry && !model.saving) {
      runInAction(() => {
        model.document = model.selectedEntry?.document ?? '';
        model.conflict = false;
        model.selectionLoad.error = undefined;
      });
    }
  }

  async save(agentId: string, overwrite = false): Promise<void> {
    const editor = this.editors.get(agentId);
    const model = editor?.model;
    if (!editor || !model || model.saving) {
      return;
    }
    const { selected, document, baseUpdatedAt } = model;
    runInAction(() => {
      model.saving = true;
      model.selectionLoad.error = undefined;
    });
    try {
      this.agents.requireEditable(agentId);
      if (selected.kind !== 'entry' || !baseUpdatedAt || !model.dirty) {
        return;
      }
      if (overwrite && !model.conflict) {
        throw new AgentInputError(agentCoreMessages.t('errorReloadMemoryFirst'));
      }
      const entry = await this.agents.mutate(agentId, () =>
        this.data.writeMemoryDocument(
          agentId,
          selected.path,
          document,
          overwrite ? undefined : baseUpdatedAt,
        ),
      );
      if (model.selected === selected) {
        runInAction(() => {
          model.selectedEntry = entry;
          if (model.document === document) {
            model.document = entry.document;
          }
          model.conflict = false;
        });
      }
      await this.refreshAfterChange(agentId, editor);
    } catch (cause) {
      const error = agentError(cause);
      if (model.selected === selected) {
        runInAction(() => {
          model.selectionLoad.error = error;
          model.conflict = error.code === StatusCode.memoryConflict || model.conflict;
        });
      }
      this.report({ agentId, error });
      throw cause;
    } finally {
      runInAction(() => {
        model.saving = false;
      });
    }
  }

  delete(agentId: string, path: string): Promise<void> {
    return this.change(agentId, async (editor) => {
      await this.data.deleteMemory(agentId, path);
      const selected = editor?.model.selected;
      if (selected?.kind === 'entry' && selected.path === path) {
        await this.select(agentId, { kind: 'index' });
      }
    });
  }

  restore(agentId: string, trashPath: string): Promise<void> {
    return this.change(agentId, async (editor) => {
      const entry = await this.data.restoreMemory(agentId, trashPath);
      const selected = editor?.model.selected;
      if (selected?.kind === 'trash' && selected.trashPath === trashPath) {
        await this.select(agentId, { kind: 'entry', path: entry.path });
      }
    });
  }

  clear(agentId: string): Promise<void> {
    return this.change(agentId, async (editor) => {
      await this.data.clearMemory(agentId);
      if (editor?.model.selected.kind === 'entry') {
        await this.select(agentId, { kind: 'index' });
      }
    });
  }

  async search(agentId: string, query: string): Promise<void> {
    const editor = this.editors.get(agentId);
    if (!editor) {
      return;
    }
    editor.search?.abort();
    const request = new AbortController();
    editor.search = request;
    const { model } = editor;
    runInAction(() => {
      model.query = query;
      model.hits = [];
      model.searchLoad.error = undefined;
      model.searchLoad.status = query.trim() ? 'loading' : 'idle';
    });
    if (!query.trim()) {
      return;
    }
    try {
      const hits = await this.data.searchMemory(agentId, query.trim(), request.signal);
      if (!request.signal.aborted) {
        runInAction(() => {
          model.hits = hits;
          model.searchLoad.status = 'ready';
        });
      }
    } catch (cause) {
      if (!request.signal.aborted) {
        runInAction(() => {
          model.searchLoad.status = 'error';
        });
        this.fail(agentId, model.searchLoad, cause);
      }
    }
  }

  private async refresh(agentId: string, editor: MemoryEditor): Promise<void> {
    editor.list?.abort();
    const request = new AbortController();
    editor.list = request;
    const { model } = editor;
    runInAction(() => {
      model.status = 'loading';
      model.error = undefined;
    });
    try {
      const [index, entries, trash] = await Promise.all([
        this.data.getMemoryIndex(agentId, request.signal),
        this.data.listMemory(agentId, request.signal),
        this.data.listTrash(agentId, request.signal),
      ]);
      if (!request.signal.aborted) {
        runInAction(() => {
          model.index = index;
          model.entries = entries;
          model.trash = trash;
          model.status = 'ready';
        });
      }
    } catch (cause) {
      if (!request.signal.aborted) {
        runInAction(() => {
          model.status = 'error';
        });
        this.fail(agentId, model, cause);
      }
    }
  }

  private async refreshAfterChange(agentId: string, editor: MemoryEditor): Promise<void> {
    if (this.editors.get(agentId) === editor) {
      await Promise.all([this.refresh(agentId, editor), this.search(agentId, editor.model.query)]);
    }
  }

  private async change(
    agentId: string,
    change: (editor: MemoryEditor | undefined) => Promise<void>,
  ): Promise<void> {
    const editor = this.editors.get(agentId);
    try {
      this.agents.requireEditable(agentId);
      await this.agents.mutate(agentId, () => change(this.editors.get(agentId)));
      const current = this.editors.get(agentId);
      if (current) {
        await this.refreshAfterChange(agentId, current);
      }
    } catch (cause) {
      this.fail(agentId, editor?.model, cause);
      throw cause;
    }
  }

  private cancel(editor: MemoryEditor): void {
    editor.list?.abort();
    editor.selection?.abort();
    editor.search?.abort();
  }

  private fail(
    agentId: string,
    model: { error: AgentError | undefined } | undefined,
    cause: unknown,
  ): void {
    const error = agentError(cause);
    if (model) {
      runInAction(() => {
        model.error = error;
      });
    }
    this.report({ agentId, error });
  }
}
