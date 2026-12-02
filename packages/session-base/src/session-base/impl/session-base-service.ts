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
  ComposerPreferences,
  IConversationPresentationDataService,
  QueueAction,
  SubmitItem,
  TurnNavigationQuery,
} from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { observable, runInAction } from 'mobx';
import { sameSubmitItem } from '../../common/same-submit-item';
import type {
  ISessionBaseService,
  QuestionDraft,
  SessionError,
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
  private readonly preferences = observable.box<ComposerPreferences>(
    {
      sendShortcut: 'modifier_enter',
      runningAction: 'steer',
    },
    { deep: false },
  );
  private readonly preferencesError = observable.box<SessionError | undefined>(undefined, {
    deep: false,
  });
  private preferencesData?: Pick<
    IConversationPresentationDataService,
    'readComposerPreferences' | 'saveComposerPreferences'
  >;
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
  get composerPreferences(): ComposerPreferences {
    return this.preferences.get();
  }
  get composerPreferencesError(): SessionError | undefined {
    return this.preferencesError.get();
  }
  initComposerPreferences(data: NonNullable<SessionBaseService['preferencesData']>): void {
    this.preferencesData = data;
    this.updatePreferences(() => data.readComposerPreferences());
  }
  setComposerPreferences(preferences: ComposerPreferences): void {
    this.updatePreferences(() => {
      this.preferencesData?.saveComposerPreferences(preferences);
      return preferences;
    });
  }
  private updatePreferences(read: () => ComposerPreferences): void {
    try {
      const preferences = read();
      runInAction(() => {
        this.preferences.set(preferences);
        this.preferencesError.set(undefined);
      });
    } catch (error) {
      runInAction(() =>
        this.preferencesError.set({
          message: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }
  initComposer(key: string, options: SessionComposerOptions): IDisposable {
    if (!this.composers.has(key)) {
      const manager = this._register(
        this.instantiation.createInstance(SessionComposerManager, key, options),
      );
      this.composers.set(key, manager);
      manager.start(
        () => this.session(manager.key),
        () => this.releaseIdleComposer(manager),
      );
    }
    const retained = this.composers.get(key);
    this.composerHolds.set(key, (this.composerHolds.get(key) ?? 0) + 1);
    return makeSafeDisposable(() => {
      if (this.composers.get(key) !== retained) {
        return;
      }
      const count = (this.composerHolds.get(key) ?? 1) - 1;
      this.composerHolds.set(key, count);
      if (retained) {
        this.releaseIdleComposer(retained);
      }
    });
  }
  private releaseIdleComposer(manager: SessionComposerManager): void {
    const { key } = manager;
    if (
      !this.composerHolds.get(key) &&
      !manager.hasUnstoredAttachments &&
      this.composers.get(key) === manager
    ) {
      this.releaseComposer(key);
    }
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
    if (!session || session.activeQuestionId) {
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
  retryComposerAttachment(key: string, id: string): void {
    this.composerManager(key).retryAttachment(id);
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
  composerAvailability(key: string) {
    const manager = this.composerManager(key);
    const session = this.session(key);
    const turnId = session?.activeTurnId;
    const sending = Boolean(session?.sending);
    const stopping =
      Boolean(session?.stoppingTurnId && session.stoppingTurnId === turnId) ||
      Boolean(session?.queue.prioritySubmissionId);
    const live = session?.sync.status === 'live';
    const ready =
      !sending &&
      !session?.activeQuestionId &&
      !session?.answering &&
      (!session || live) &&
      manager.canSend();
    const queue = Boolean(live && session.capabilities.queue);
    const queueEditIssue = this.composerQueueEditIssue(key);
    const queueWritable = queue && !session?.queueUpdating && !stopping;
    return {
      turnId,
      stopping,
      sending,
      canSend: ready && (!turnId || queue),
      canSteer: Boolean(
        ready && turnId && !stopping && session?.steerSupported && manager.canSteer(),
      ),
      canStop: Boolean(turnId && session?.capabilities.interrupt),
      canSave: ready && queueWritable && !queueEditIssue,
      canEditLatest: Boolean(
        queueWritable &&
          !manager.model.queueEdit &&
          session?.queue.submissionIds.some(
            (id) => session.submissions.get(id)?.item.kind !== 'delegation',
          ),
      ),
      queueEditIssue,
    };
  }
  private composerQueueEditIssue(key: string): 'gone' | 'changed' | undefined {
    const edit = this.composers.get(key)?.model.queueEdit;
    const session = this.session(key);
    if (!edit || !session || session.sync.status !== 'live' || edit.saved) {
      return undefined;
    }
    const submission = session.submissions.get(edit.submissionId);
    if (
      !session.queue.submissionIds.includes(edit.submissionId) ||
      submission?.status !== 'queued'
    ) {
      return 'gone';
    }
    if (edit.revision !== session.queue.revision && !sameSubmitItem(edit.item, submission.item)) {
      return 'changed';
    }
    return undefined;
  }
  editLatestQueued(key: string): Promise<boolean> {
    const session = this.session(key);
    const id = session?.queue.submissionIds.findLast(
      (id) => session.submissions.get(id)?.item.kind !== 'delegation',
    );
    return id && session
      ? this.editQueued(key, id, session.queue.revision)
      : Promise.resolve(false);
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
    const cancelled = this.composerManager(key).cancelQueueEdit();
    if (cancelled) {
      this.clearError(key);
    }
    return cancelled;
  }
  submitComposer(key: string, intent: 'send' | 'steer' = 'send'): void | Promise<void> {
    const manager = this.composerManager(key);
    if (manager.model.queueEdit) {
      return this.saveComposerQueueEdit(key);
    }
    manager.stage((item) => {
      if (!this.send(key, item, intent, crypto.randomUUID(), true)) {
        throw new Error('Message could not be staged');
      }
    });
  }
  private async saveComposerQueueEdit(key: string): Promise<void> {
    const session = this.session(key);
    const manager = this.composers.get(key);
    if (
      !manager ||
      session?.sync.status !== 'live' ||
      session.activeQuestionId ||
      session.answering ||
      session.queueUpdating ||
      session.stoppingTurnId ||
      session.queue.prioritySubmissionId ||
      this.composerQueueEditIssue(key)
    ) {
      return;
    }
    const edit = manager.prepareQueueEdit(session.queue.revision);
    if (!edit) {
      return;
    }
    const composerHold = this.initComposer(key, {});
    try {
      await this.command(key, async ({ manager: session }) => {
        const saved = await session.commands.updateQueue(
          { type: 'replace', submissionId: edit.submissionId, item: edit.item },
          edit.revision,
        );
        manager.finishQueueEdit(saved);
      });
    } finally {
      composerHold.dispose();
    }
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
    const manager = this.entries.get(key)?.manager;
    if (
      !manager ||
      manager.model.activeQuestionId ||
      manager.model.answering ||
      !manager.commands.stage(item, intent === 'send', requestId, consumeEditor)
    ) {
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
  interrupt(key: string, turnId?: string): void {
    void this.entries.get(key)?.manager.commands.interrupt(turnId);
  }
  answer(key: string, id: string, answer: Answer): void {
    if (this.composers.get(key)?.model.savingQueueEdit) {
      return;
    }
    void this.command(key, async ({ manager }) => {
      if ((await manager.commands.answer(id, answer)) === 'closed') {
        manager.refresh(true);
      }
    });
  }
  selectQuestion(key: string, id: string): void {
    const model = this.entries.get(key)?.manager.model;
    if (model?.pendingQuestionIds.includes(id)) {
      runInAction(() => {
        model.selectedQuestionId = id;
      });
    }
  }
  setQuestionIndex(key: string, id: string, index: number): void {
    const entry = this.entries.get(key)?.manager.model.interactions.get(id);
    const request = entry?.interaction.request;
    if (
      entry?.canRespond &&
      !entry.answering &&
      request &&
      'questions' in request &&
      request.questions[index]
    ) {
      runInAction(() => {
        entry.questionIndex = index;
      });
    }
  }
  setQuestionDraft(key: string, id: string, questionId: string, draft: QuestionDraft): void {
    const entry = this.entries.get(key)?.manager.model.interactions.get(id);
    const request = entry?.interaction.request;
    if (
      entry?.canRespond &&
      !entry.answering &&
      request &&
      'questions' in request &&
      request.questions.some((question) => question.id === questionId && !question.secret)
    ) {
      runInAction(() => entry.questionDraft.set(questionId, draft));
    }
  }
  updateQueue(key: string, action: QueueAction, revision?: number): Promise<boolean> {
    return (
      this.entries.get(key)?.manager.commands.updateQueue(action, revision) ??
      Promise.resolve(false)
    );
  }
  resumeQueue(key: string): void {
    const session = this.session(key);
    if (session && !session.stoppingTurnId && !session.queue.prioritySubmissionId) {
      void this.updateQueue(key, { type: 'resume' });
    }
  }
  pauseQueue(key: string): void {
    void this.updateQueue(key, { type: 'pause' }, this.session(key)?.queue.revision);
  }
  sendQueuedNow(
    key: string,
    id: string,
    revision: number,
    expectedTurnId: string | undefined,
  ): void {
    void this.updateQueue(key, { type: 'send_now', submissionId: id, expectedTurnId }, revision);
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
    const session = this.session(key);
    const submission = session?.submissions.get(id);
    if (
      session?.sync.status !== 'live' ||
      !session.capabilities.queue ||
      session.queueUpdating ||
      session.stoppingTurnId ||
      session.queue.prioritySubmissionId ||
      session.queue.revision !== revision ||
      !session.queue.submissionIds.includes(id) ||
      submission?.status !== 'queued'
    ) {
      return false;
    }
    return this.beginComposerQueueEdit(key, id, revision, submission.item);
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
