import {
  Disposable,
  DisposableStore,
  type IDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import {
  type Answer,
  type DelegationGrantUse,
  type DelegationOwner,
  type DelegationSummary,
  type DelegationTarget,
  type DelegationTask,
  IDelegationDataService,
} from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { ISessionBaseService } from '@batonai/session-base';
import { observable, reaction, runInAction } from 'mobx';
import type {
  DelegationOwnerRegistration,
  DelegationPending,
  IDelegationBaseService,
} from '../delegation-base.interface';

const idle: DelegationPending = { busy: false };
const running = new Set(['running', 'waiting_approval', 'waiting_answer', 'waiting_parent']);
const waiting = new Set(['waiting_approval', 'waiting_answer']);
function ownerKey(owner: DelegationOwner) {
  return `${owner.kind}:${owner.id}`;
}
function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
export class DelegationBaseService extends Disposable implements IDelegationBaseService {
  static readonly deps = [
    IDelegationDataService,
    ISessionBaseService,
    IDaemonStreamService,
  ] as const;
  declare readonly _serviceBrand: undefined;
  private readonly opening = this._register(new Emitter<[string]>());
  readonly onOpenTask = this.opening.event;
  requestOpenTask(id: string): void {
    this.opening.fire(id);
  }
  private readonly tasks = observable.map<string, DelegationTask>({}, { deep: false });
  private readonly summaries = observable.map<string, DelegationSummary>({}, { deep: false });
  private readonly operations = observable.map<string, DelegationPending>({}, { deep: false });
  private readonly uses = observable.map<string, readonly DelegationGrantUse[]>(
    {},
    { deep: false },
  );
  private readonly state = observable.object(
    { targets: [] as readonly DelegationTarget[], error: undefined as string | undefined },
    { targets: observable.ref },
  );
  private readonly owners = new Map<string, DelegationOwnerRegistration>();
  private readonly holds = new Map<string, number>();
  private readonly opened = new Map<string, number>();
  private readonly pendingReads = new Set<string>();
  private scheduled = false;
  private started = false;
  private generation = 0;
  private summaryRevision = 0;
  private readonly controller = new AbortController();
  constructor(
    private readonly data: IDelegationDataService,
    private readonly sessions: ISessionBaseService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
  }
  get targets() {
    return this.state.targets;
  }
  get error() {
    return this.state.error;
  }
  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    const subscription = this._register(
      this.data.subscribe((push) => {
        if (push.type === 'invalid') {
          void this.refresh();
          return;
        }
        this.generation++;
        this.apply(push.task, true);
        void this.refreshSummaries();
      }),
    );
    this._register(this.stream.onResync(() => this.refresh()));
    void subscription.ready.then((ready) => {
      if (ready && !this.controller.signal.aborted) {
        void this.refresh();
      }
    });
  }
  async refresh(): Promise<void> {
    await Promise.all([
      this.refreshSummaries(),
      this.loadTargets(),
      this.read([...this.holds.keys()]),
      ...[...this.opened.keys()].map((id) => this.loadGrants(id)),
    ]);
  }
  private async loadTargets(): Promise<void> {
    try {
      const targets = await this.data.listTargets(this.controller.signal);
      if (!this.controller.signal.aborted) {
        runInAction(() => {
          this.state.targets = targets;
        });
      }
    } catch (error) {
      this.fail(error);
    }
  }
  private async refreshSummaries(): Promise<void> {
    const revision = ++this.summaryRevision;
    try {
      const rows = await this.data.listSummaries(this.controller.signal);
      if (this.controller.signal.aborted || revision !== this.summaryRevision) {
        return;
      }
      runInAction(() => {
        this.summaries.clear();
        for (const row of rows) {
          this.summaries.set(ownerKey(row.parent), row);
        }
        this.state.error = undefined;
      });
    } catch (error) {
      this.fail(error);
    }
  }
  private fail(error: unknown): void {
    if (!this.controller.signal.aborted) {
      runInAction(() => {
        this.state.error = message(error);
      });
    }
  }
  task(id: string) {
    return this.tasks.get(id);
  }
  taskOf(key: string, id: string) {
    return this.sessions.session(key)?.items.get(id)?.data.sessionId;
  }
  titleOf(key: string, id: string) {
    return this.sessions.session(key)?.items.get(id)?.text ?? '';
  }
  isCompact(key: string, id: string): boolean {
    const taskId = this.taskOf(key, id);
    if (!taskId) {
      return false;
    }
    for (const [itemId, item] of this.sessions.session(key)?.items ?? []) {
      if (item.kind === 'delegation' && item.data.sessionId === taskId) {
        return itemId !== id;
      }
    }
    return false;
  }
  hold(id: string): IDisposable {
    this.holds.set(id, (this.holds.get(id) ?? 0) + 1);
    if (!this.tasks.has(id)) {
      this.schedule(id);
    }
    return makeSafeDisposable(() => {
      const n = (this.holds.get(id) ?? 1) - 1;
      if (n) {
        this.holds.set(id, n);
      } else {
        this.holds.delete(id);
      }
    });
  }
  private schedule(id: string): void {
    this.pendingReads.add(id);
    if (this.scheduled) {
      return;
    }
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      const ids = [...this.pendingReads];
      this.pendingReads.clear();
      void this.read(ids);
    });
  }
  private async read(ids: string[]): Promise<void> {
    if (!ids.length || this.controller.signal.aborted) {
      return;
    }
    const generation = this.generation;
    try {
      const tasks = await this.data.getTasks(ids, this.controller.signal);
      if (this.controller.signal.aborted) {
        return;
      }
      if (generation !== this.generation) {
        for (const id of ids) {
          this.schedule(id);
        }
        return;
      }
      for (const task of tasks) {
        this.apply(task);
        if (!this.pending(task.taskId).busy) {
          runInAction(() => this.operations.set(task.taskId, idle));
        }
      }
    } catch (error) {
      for (const id of ids) {
        runInAction(() => this.operations.set(id, { busy: false, error: message(error) }));
      }
    }
  }
  private apply(task: DelegationTask, pushed = false): void {
    const previous = this.tasks.get(task.taskId);
    runInAction(() => {
      this.tasks.set(task.taskId, task);
      const key = ownerKey(task.parent),
        summary = this.summaries.get(key);
      if (pushed && previous && summary) {
        this.summaries.set(key, {
          ...summary,
          running: Math.max(
            0,
            summary.running +
              Number(running.has(task.status)) -
              Number(running.has(previous.status)),
          ),
          waiting: Math.max(
            0,
            summary.waiting +
              Number(waiting.has(task.status)) -
              Number(waiting.has(previous.status)),
          ),
        });
      }
    });
    if (this.opened.has(task.taskId) && previous?.grantUses !== task.grantUses) {
      void this.loadGrants(task.taskId);
    }
  }
  summary(parent: DelegationOwner) {
    return this.summaries.get(ownerKey(parent));
  }
  pending(id: string) {
    return this.operations.get(id) ?? idle;
  }
  private async command(id: string, run: () => Promise<void>): Promise<void> {
    if (this.pending(id).busy) {
      return;
    }
    runInAction(() => this.operations.set(id, { busy: true }));
    try {
      await run();
      runInAction(() => this.operations.set(id, idle));
      this.schedule(id);
    } catch (error) {
      runInAction(() => this.operations.set(id, { busy: false, error: message(error) }));
    }
  }
  answerQuestion(id: string, interactionId: string, answer: Answer): void {
    void this.command(id, () => this.data.answerQuestion(id, interactionId, answer));
  }
  answerApproval(
    id: string,
    interactionId: string,
    status: 'approved' | 'declined',
    scope: 'once' | 'session' | 'parent_session',
  ): void {
    void this.command(id, () => this.data.answerApproval(id, interactionId, status, scope));
  }
  registerOwner(kind: string, owner: DelegationOwnerRegistration): IDisposable {
    if (this.owners.has(kind)) {
      throw new Error(`Session owner already registered: ${kind}`);
    }
    this.owners.set(kind, owner);
    return makeSafeDisposable(() => this.owners.delete(kind));
  }
  openTask(id: string): { sessionKey: string } & IDisposable {
    const sessionKey = `delegation:${id}`,
      resources = new DisposableStore();
    resources.add(this.hold(id));
    this.opened.set(id, (this.opened.get(id) ?? 0) + 1);
    let opened = false;
    resources.add({
      dispose: reaction(
        () => this.task(id),
        (task) => {
          if (!task || opened) {
            return;
          }
          const owner = this.owners.get(task.owner.kind);
          if (!owner) {
            runInAction(() =>
              this.operations.set(id, {
                busy: false,
                error: `Unsupported session owner: ${task.owner.kind}`,
              }),
            );
            return;
          }
          opened = true;
          resources.add(this.sessions.open(sessionKey, { source: owner.source(task.owner) }));
          resources.add(this.sessions.initComposer(sessionKey, { store: owner.drafts }));
          if (owner.slots) {
            resources.add(this.sessions.registerSlots(sessionKey, owner.slots));
          }
          void this.loadGrants(id);
        },
        { fireImmediately: true },
      ),
    });
    const dispose = makeSafeDisposable(() => {
      resources.dispose();
      const n = (this.opened.get(id) ?? 1) - 1;
      if (n) {
        this.opened.set(id, n);
      } else {
        this.opened.delete(id);
      }
    });
    return { sessionKey, dispose: () => dispose.dispose() };
  }
  private async loadGrants(id: string): Promise<void> {
    try {
      const uses = await this.data.listGrantUses(id, this.controller.signal);
      if (this.opened.has(id) && !this.controller.signal.aborted) {
        runInAction(() => this.uses.set(id, uses));
      }
    } catch (error) {
      runInAction(() => this.operations.set(id, { busy: false, error: message(error) }));
    }
  }
  grantUse(id: string, interactionId: string) {
    return this.uses.get(id)?.find((use) => use.interactionId === interactionId);
  }
  selectMention(key: string, id: string, text: string): void {
    const target = this.targets.find((t) => `${t.kind}:${t.id}` === id);
    if (target) {
      this.addMention(key, target);
    }
    this.sessions.setComposerText(key, text);
  }
  mentions(key: string) {
    return this.sessions.composer(key).mentions ?? [];
  }
  addMention(key: string, target: DelegationTarget): void {
    this.sessions.setComposerMentions(key, [
      ...this.mentions(key).filter((t) => t.kind !== target.kind || t.id !== target.id),
      target,
    ]);
  }
  takeMentions(key: string, text: string) {
    const result = this.mentions(key)
      .filter((t) => text.includes(`@${t.name}`))
      .map(({ kind, id, name }) => ({ kind, id, name }));
    return result.length ? result : undefined;
  }
  override dispose(): void {
    this.controller.abort();
    super.dispose();
  }
}
