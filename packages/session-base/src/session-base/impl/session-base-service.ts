import { IInstantiationService } from '@batonai/bedrock/di';
import {
  Disposable,
  EmptyDispose,
  type IDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import type {
  Answer,
  CompletionPosition,
  QueueAction,
  SubmitItem,
  TurnNavigationQuery,
} from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { observable, runInAction } from 'mobx';
import type {
  ISessionBaseService,
  SessionHandlers,
  SessionOpenOptions,
  SessionSlots,
  SessionSnapshot,
} from '../session-base.interface';
import { SessionAttachmentManager } from './session-attachment-manager';
import { SessionImageManager } from './session-image-manager';
import { SessionManager } from './session-manager';

interface Entry {
  readonly manager: SessionManager;
  readonly handlers: SessionHandlers;
  holds: number;
}
export class SessionBaseService extends Disposable implements ISessionBaseService {
  static readonly deps = [IInstantiationService, IDaemonStreamService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly entries = observable.map<string, Entry>({}, { deep: false });
  private readonly slotSets = observable.map<string, SessionSlots>({}, { deep: false });
  private readonly slotHolds = new Map<string, { slots: SessionSlots }[]>();
  private readonly images: SessionImageManager;
  private readonly attachments: SessionAttachmentManager;
  constructor(
    private readonly instantiation: IInstantiationService,
    stream: IDaemonStreamService,
  ) {
    super();
    this.images = this._register(instantiation.createInstance(SessionImageManager));
    this.attachments = this._register(instantiation.createInstance(SessionAttachmentManager));
    this._register(
      stream.onResync(async () => {
        for (const entry of this.entries.values()) {
          if (entry.holds) {
            entry.manager.refresh(true);
          }
        }
      }),
    );
  }
  open<T extends SessionSnapshot>(key: string, options: SessionOpenOptions<T>): IDisposable {
    let entry = this.entries.get(key);
    if (!entry) {
      const handlers = options.handlers ?? {};
      const manager = this._register(
        this.instantiation.createInstance(SessionManager, key, options.source, handlers),
      );
      entry = { manager, handlers, holds: 0 };
      const created = entry;
      runInAction(() => this.entries.set(key, created));
    }
    if (entry.holds++ === 0) {
      entry.manager.start();
    }
    return this.hold(key, entry);
  }
  private hold(key: string, entry: Entry): IDisposable {
    return makeSafeDisposable(() => {
      if (this.entries.get(key) === entry && --entry.holds === 0) {
        entry.manager.stop();
      }
    });
  }
  private async command(key: string, run: (entry: Entry) => Promise<unknown>): Promise<void> {
    const entry = this.entries.get(key);
    if (!entry) {
      return;
    }
    if (entry.holds++ === 0) {
      entry.manager.start();
    }
    const hold = this.hold(key, entry);
    try {
      await run(entry);
    } finally {
      hold.dispose();
    }
  }
  session(key: string) {
    return this.entries.get(key)?.manager.model;
  }
  destroy(key: string): void {
    const entry = this.entries.get(key);
    runInAction(() => {
      this.entries.delete(key);
      this.slotSets.delete(key);
      this.slotHolds.delete(key);
    });
    if (entry) {
      this._store.delete(entry.manager);
    }
  }
  ready(key: string, retry = false): Promise<boolean> {
    return this.entries.get(key)?.manager.ready(retry) ?? Promise.resolve(false);
  }
  refresh(key: string, authoritative = false): void {
    this.entries.get(key)?.manager.refresh(authoritative);
  }
  retry(key: string): void {
    this.entries.get(key)?.manager.retry();
  }
  loadOlder(key: string): Promise<void> {
    return this.entries.get(key)?.manager.loadOlder() ?? Promise.resolve();
  }
  async readTurnNavigation(key: string, query: TurnNavigationQuery) {
    return this.entries.get(key)?.manager.readTurnNavigation(query);
  }
  send(
    key: string,
    item: SubmitItem,
    intent: 'send' | 'steer' = 'send',
    requestId = crypto.randomUUID(),
    consumeEditor = false,
  ): boolean {
    const commands = this.entries.get(key)?.manager.commands;
    if (!commands?.stage(item, intent === 'send', requestId, consumeEditor)) {
      return false;
    }
    void this.command(key, (entry) =>
      entry.manager.commands.send(item, intent === 'send', requestId, true),
    );
    return true;
  }
  resend(key: string, target: { pendingKey: string } | { turnId: string }): void {
    if (!this.session(key)?.capabilities.send) {
      return;
    }
    void this.command(key, (entry) => entry.manager.commands.resend(target));
  }
  interrupt(key: string): void {
    void this.entries.get(key)?.manager.commands.interrupt();
  }
  answer(key: string, id: string, answer: Answer): void {
    void this.entries.get(key)?.manager.commands.answer(id, answer);
  }
  updateQueue(key: string, action: QueueAction, revision?: number): Promise<boolean> {
    return (
      this.entries.get(key)?.manager.commands.updateQueue(action, revision) ??
      Promise.resolve(false)
    );
  }
  resumeQueue(key: string): void {
    void this.updateQueue(key, { type: 'resume' });
  }
  pauseQueue(key: string): void {
    void this.updateQueue(key, { type: 'pause' }, this.session(key)?.queue.revision);
  }
  sendQueuedNow(key: string, id: string, revision: number): void {
    this.entries.get(key)?.manager.commands.sendQueuedNow(id, revision);
  }
  removeQueued(key: string, id: string): void {
    void this.updateQueue(key, { type: 'remove', submissionId: id });
  }
  moveQueued(key: string, id: string, target: string, revision: number): void {
    this.entries.get(key)?.manager.commands.moveQueued(id, target, revision);
  }
  replaceQueued(key: string, id: string, item: SubmitItem, revision: number): Promise<boolean> {
    return this.updateQueue(key, { type: 'replace', submissionId: id, item }, revision);
  }
  image(id: string) {
    return this.images.images.get(id);
  }
  holdImage(id: string): IDisposable {
    return this.images.hold(id);
  }
  retryImage(id: string): void {
    this.images.retry(id);
  }
  attachment(id: string) {
    return this.attachments.get(id);
  }
  holdAttachment(id: string): IDisposable {
    return this.attachments.hold(id);
  }
  attachmentPreview(id: string) {
    return this.attachments.preview(id);
  }
  loadAttachment(id: string, reload = false): void {
    void this.attachments.load(id, reload);
  }
  openAttachment(key: string, id: string, name: string): void {
    this.entries.get(key)?.handlers.openAttachment?.(id, name);
  }
  async openResource(key: string, href: string, kind?: 'path') {
    return this.entries.get(key)?.handlers.openResource?.(href, kind);
  }
  completionShown(key: string, position: CompletionPosition): void {
    this.entries.get(key)?.handlers.completionShown?.(position);
  }
  async editQueued(key: string, id: string, revision: number): Promise<boolean> {
    return this.entries.get(key)?.handlers.editQueued?.(id, revision) ?? false;
  }
  slots(key: string): SessionSlots {
    return this.slotSets.get(key) ?? {};
  }
  registerSlots(key: string, slots: SessionSlots): IDisposable {
    if (!this.entries.has(key)) {
      return EmptyDispose;
    }
    const token = { slots };
    const holds = this.slotHolds.get(key) ?? [];
    holds.push(token);
    this.slotHolds.set(key, holds);
    runInAction(() => this.slotSets.set(key, slots));
    return makeSafeDisposable(() => {
      if (this.slotHolds.get(key) !== holds) {
        return;
      }
      const index = holds.indexOf(token);
      if (index >= 0) {
        holds.splice(index, 1);
      }
      runInAction(() => {
        const active = holds.at(-1);
        if (active) {
          this.slotSets.set(key, active.slots);
        } else {
          this.slotSets.delete(key);
          this.slotHolds.delete(key);
        }
      });
    });
  }

  clearError(key: string): void {
    const model = this.session(key);
    if (model) {
      runInAction(() => {
        model.commandError = undefined;
      });
    }
  }
  reportError(key: string, error: unknown): void {
    const entry = this.entries.get(key);
    if (entry) {
      void entry.manager.commands.run(async () => {
        throw error;
      });
    }
  }
  submittedTurn(key: string, id: string): void {
    this.entries.get(key)?.manager.commands.submittedTurn(id);
  }
  override dispose(): void {
    for (const key of this.entries.keys()) {
      this.destroy(key);
    }
    super.dispose();
  }
}
