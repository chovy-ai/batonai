import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { type AgentInput, IAgentDataService } from '@batonai/data-service';
import { runInAction } from 'mobx';
import type { AgentAutosaveInput } from '../agent.interface';
import { agentError, type ReportError } from './agent-error';
import type { AgentListManager } from './agent-list-manager';
import { validateAgentInput } from './agent-validation';
import type { AutosaveModel } from './autosave-model';

type Field = keyof AgentAutosaveInput;
const fields = [
  'name',
  'description',
  'avatar',
  'provider',
  'model',
  'reasoningEffort',
  'serviceTier',
  'permissionMode',
  'conversationStarters',
] as const satisfies readonly Field[];

export class AutosaveManager extends Disposable {
  static readonly deps = [IAgentDataService] as const;
  private readonly revisions = new Map<Field, number>();
  private readonly quiet = new Set<Field>();
  private readonly waiting = new Set<Field>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastWrite: Promise<void> | undefined;
  private writes = 0;

  constructor(
    private readonly id: string,
    private readonly model: AutosaveModel,
    private readonly agents: AgentListManager,
    private readonly report: ReportError,
    private readonly didAutosave: (agentId: string) => void,
    private readonly data: IAgentDataService,
  ) {
    super();
    this._register(makeSafeDisposable(() => clearTimeout(this.timer)));
  }

  update(input: AgentAutosaveInput, quiet = false): void {
    try {
      this.agents.requireEditable(this.id);
      const immediate = new Set<Field>();
      const changed = fields.filter((field) => input[field] !== undefined);
      const patch = Object.fromEntries(changed.map((field) => [field, input[field]]));
      for (const field of changed) {
        if (quiet) {
          this.quiet.add(field);
        } else {
          this.quiet.delete(field);
        }
        this.revisions.set(field, (this.revisions.get(field) ?? 0) + 1);
        if (field === 'name' || field === 'description') {
          this.waiting.add(field);
        } else {
          immediate.add(field);
        }
      }
      runInAction(() => {
        this.model.input = { ...this.model.input, ...patch };
        this.model.pending = this.waiting.size > 0;
        this.model.errors = validateAgentInput(
          this.model.input,
          this.agents.model.agents.values(),
          this.id,
        );
      });
      if (changed.some((field) => field === 'name' || field === 'description')) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => {
          this.flush();
        }, 500);
      }
      this.enqueue(immediate);
    } catch (cause) {
      this.fail(cause);
    }
  }

  private flush(fields: ReadonlySet<Field> = new Set(this.waiting)): void {
    clearTimeout(this.timer);
    this.waiting.clear();
    runInAction(() => {
      this.model.pending = false;
    });
    this.enqueue(fields);
  }

  finish(): Promise<void> {
    this.flush();
    return this.lastWrite ?? Promise.resolve();
  }

  retry(): void {
    this.flush(new Set(Object.keys(this.model.input) as Field[]));
  }

  private enqueue(fields: ReadonlySet<Field>): void {
    if (fields.size) {
      this.lastWrite = this.write(fields);
    }
  }

  private fail(cause: unknown): void {
    const error = agentError(cause);
    runInAction(() => {
      this.model.error = error;
    });
    this.report({ agentId: this.id, error });
  }

  private async write(fields: ReadonlySet<Field>): Promise<void> {
    const silent = new Set(this.quiet);
    const revisions = new Map([...fields].map((field) => [field, this.revisions.get(field)]));
    if (!revisions.size) {
      return;
    }
    this.writes += 1;
    runInAction(() => {
      this.model.saving = true;
    });
    try {
      await this.agents.mutate(this.id, async () => {
        const entries = [...revisions]
          .filter(
            ([field, revision]) =>
              this.revisions.get(field) === revision && this.model.input[field] !== undefined,
          )
          .map(([field]) => [field, this.model.input[field]] as const);
        const errors = validateAgentInput(
          Object.fromEntries(entries),
          this.agents.model.agents.values(),
          this.id,
        );
        const input: AgentInput = Object.fromEntries(
          entries.filter(([field]) => !Object.hasOwn(errors, field)),
        );
        if (!Object.keys(input).length) {
          return;
        }
        const saved = await this.data.updateAgent(this.id, input);
        this.agents.put(saved);
        runInAction(() => {
          const remaining = { ...this.model.input };
          for (const field of Object.keys(input) as Field[]) {
            if (this.revisions.get(field) === revisions.get(field)) {
              delete remaining[field];
            }
          }
          this.model.input = remaining;
          if (!Object.keys(remaining).length) {
            this.model.error = undefined;
          }
        });
        if (Object.keys(input).some((field) => !silent.has(field as Field))) {
          this.didAutosave(this.id);
        }
      });
    } catch (cause) {
      this.fail(cause);
    } finally {
      this.writes -= 1;
      runInAction(() => {
        this.model.saving = this.writes > 0;
      });
    }
  }
}
