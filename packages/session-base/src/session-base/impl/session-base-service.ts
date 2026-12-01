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
import type { SessionComposerDraft, SessionComposerOptions } from '../session-composer.interface';
import { SessionAttachmentManager } from './session-attachment-manager';
import { SessionComposerManager } from './session-composer-manager';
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
  private readonly composerHolds = new Map<string, number>();
  private readonly composers = new Map<string, SessionComposerManager>();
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
  initComposer(key: string, options: SessionComposerOptions): IDisposable {
    if (!this.composers.has(key)) {
      const manager = this._register(
        this.instantiation.createInstance(SessionComposerManager, key, options),
      );
      this.composers.set(key, manager);
      manager.start();
    }
    const retained = this.composers.get(key);
    this.composerHolds.set(key, (this.composerHolds.get(key) ?? 0) + 1);
    return makeSafeDisposable(() => {
      if (this.composers.get(key) !== retained) {
        return;
      }
      const count = (this.composerHolds.get(key) ?? 1) - 1;
      if (count) {
        this.composerHolds.set(key, count);
      } else {
        this.releaseComposer(key);
      }
    });
  }
  private composerManager(key: string): SessionComposerManager {
    if (!this.composers.has(key)) {
      this.initComposer(key, {});
    }
    const manager = this.composers.get(key);
    if (!manager) {
      throw new Error('Composer is unavailable');
    }
    return manager;
  }
  composer(key: string) {
    return this.composerManager(key).model;
  }
  setComposerText(key: string, text: string): void {
    this.composerManager(key).setText(text);
  }
  setComposerQuote(key: string, quote?: string): void {
    this.composerManager(key).setQuote(quote);
  }
  getComposerPromptHistory(key: string): readonly string[] | undefined {
    const session = this.session(key);
    if (
      !session ||
      [...session.interactions.values()].some(
        ({ interaction }) => interaction.kind === 'question' && interaction.status === 'pending',
      )
    ) {
      return undefined;
    }
    return session.orderedTurnIds.toReversed().flatMap((turnId) => {
      const ids = session.turns.get(turnId)?.messageIds ?? [];
      return ids.toReversed().flatMap((id) => {
        const message = session.messages.get(id)?.message;
        return message?.role === 'user' && !message.kind && message.text.trim()
          ? [message.text]
          : [];
      });
    });
  }
  setComposerMentions(key: string, mentions: SubmitItem['mentions']): void {
    this.composerManager(key).setMentions(mentions);
  }
  addComposerFiles(key: string, files: readonly File[]): void {
    this.composerManager(key).addFiles(files);
  }
  removeComposerAttachment(key: string, id: string): void {
    this.composerManager(key).removeAttachment(id);
  }
  foldComposerPaste(key: string, text: string): boolean {
    return this.composerManager(key).foldPastedText(text);
  }
  restoreComposerPaste(key: string, id: string): Promise<boolean> {
    return this.composerManager(key).restorePastedText(id);
  }
  canSendComposer(key: string): boolean {
    return this.composerManager(key).canSend();
  }
  stageComposer(key: string, accept?: (item: SubmitItem) => void) {
    return this.composerManager(key).stage(accept);
  }
  restoreComposer(key: string, item: SubmitItem): void {
    this.composerManager(key).restore(item);
  }
  captureComposer(key: string): SessionComposerDraft {
    return this.composerManager(key).capture();
  }
  applyComposer(key: string, draft: SessionComposerDraft): void {
    this.composerManager(key).apply(draft);
  }
  clearComposer(key: string): void {
    this.composerManager(key).clear();
  }
  moveComposer(from: string, to: string): void {
    const manager = this.composers.get(from);
    if (!manager) {
      return;
    }
    manager.move(to);
    this.releaseComposer(to);
    this.composerHolds.set(to, this.composerHolds.get(from) ?? 1);
    this.composerHolds.delete(from);
    this.composers.delete(from);
    this.composers.set(to, manager);
  }
  releaseComposer(key: string): void {
    this.composerHolds.delete(key);
    const manager = this.composers.get(key);
    this.composers.delete(key);
    if (manager) {
      this._store.delete(manager);
    }
  }
  beginComposerQueueEdit(key: string, id: string, revision: number, item: SubmitItem): boolean {
    return this.composerManager(key).beginQueueEdit(id, revision, item);
  }
  prepareComposerQueueEdit(key: string) {
    return this.composerManager(key).prepareQueueEdit();
  }
  finishComposerQueueEdit(key: string, saved: boolean): void {
    this.composerManager(key).finishQueueEdit(saved);
  }
  cancelComposerQueueEdit(key: string): boolean {
    return this.composerManager(key).cancelQueueEdit();
  }
  submitComposer(key: string, intent: 'send' | 'steer' = 'send'): void {
    const manager = this.composerManager(key);
    if (manager.model.queueEdit) {
      void this.saveComposerQueueEdit(key);
      return;
    }
    manager.stage((item) => {
      if (!this.send(key, item, intent, crypto.randomUUID(), true)) {
        throw new Error('Message could not be staged');
      }
    });
  }
  private async saveComposerQueueEdit(key: string): Promise<void> {
    const edit = this.prepareComposerQueueEdit(key);
    if (!edit) {
      return;
    }
    const saved = await this.replaceQueued(key, edit.submissionId, edit.item, edit.revision);
    this.finishComposerQueueEdit(key, saved);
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
    this.releaseComposer(key);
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
  openAttachment(key: string, id: string, name: string): boolean {
    const open = this.entries.get(key)?.handlers.openAttachment;
    open?.(id, name);
    return Boolean(open);
  }
  canOpenResource(key: string): boolean {
    return Boolean(this.entries.get(key)?.handlers.openResource);
  }
  async openResource(key: string, href: string, kind?: 'path') {
    return this.entries.get(key)?.handlers.openResource?.(href, kind);
  }
  completionShown(key: string, position: CompletionPosition): void {
    this.entries.get(key)?.handlers.completionShown?.(position);
  }
  async editQueued(key: string, id: string, revision: number): Promise<boolean> {
    const handler = this.entries.get(key)?.handlers.editQueued;
    if (handler) {
      return handler(id, revision);
    }
    const item = this.session(key)?.submissions.get(id)?.item;
    return item ? this.beginComposerQueueEdit(key, id, revision, item) : false;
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
