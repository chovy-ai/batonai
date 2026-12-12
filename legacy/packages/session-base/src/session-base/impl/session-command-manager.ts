import { Disposable } from '@batonai/bedrock/dispose';
import type {
  Answer,
  PendingSubmissionDraft,
  QueueAction,
  SubmitItem,
} from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { runInAction } from 'mobx';
import { conversationCoreMessages } from '../../common/i18n';
import { sameSubmitItem } from '../../common/same-submit-item';
import type { ISessionSource, SessionError } from '../session-base.interface';
import { reconcilePending, writeQueue, writeSubmission } from './apply-event';
import { PendingMessageModel } from './pending-message-model';
import type { SessionModel } from './session-model';

export class SessionCommandManager extends Disposable {
  static readonly deps = [] as const;
  private earlyStopError?: { id: string; error: SessionError };
  private restored = false;
  private saved: readonly PendingSubmissionDraft[] = [];

  constructor(
    private readonly model: SessionModel,
    private readonly data: ISessionSource,
  ) {
    super();
  }

  restorePending(): void {
    if (this.restored) {
      return;
    }
    try {
      const pending = this.data.sending?.readOutbox?.() ?? [];
      this.saved = pending;
      this.restored = true;
      runInAction(() => {
        for (const { requestId, item, submitOnly } of pending) {
          if (!this.model.pending.has(requestId)) {
            const message = new PendingMessageModel(requestId, item, submitOnly);
            message.status = 'uncertain';
            message.error = { message: conversationCoreMessages.t('uncertainSendOnClose') };
            this.model.pending.set(requestId, message);
          }
        }
      });
    } catch (error) {
      runInAction(() => {
        this.model.commandError = this.data.describeError(error);
      });
    }
  }

  async send(
    content: SubmitItem,
    submitOnly = false,
    requestId: string = crypto.randomUUID(),
    staged = false,
  ): Promise<void> {
    if (!this.data.sending) {
      return;
    }
    const pending = new PendingMessageModel(requestId, content, submitOnly);
    runInAction(() => {
      this.model.pending.set(pending.key, pending);
    });
    try {
      if (!staged) {
        this.persist(pending);
      }
      if (!submitOnly && this.model.activeTurnId) {
        const steered = await this.steer(pending);
        if (steered) {
          return;
        }
      }
      if (!pending.submitOnly) {
        runInAction(() => {
          pending.submitOnly = true;
        });
        this.persist(pending);
      }
      await this.submit(pending);
    } catch (error) {
      runInAction(() => {
        pending.status = this.data.sending?.isDefinitiveRejection?.(error) ? 'failed' : 'uncertain';
        pending.error = this.data.describeError(error);
      });
    }
  }

  private save(entries: readonly PendingSubmissionDraft[], consumeEditor = false): void {
    this.data.sending?.writeOutbox?.(entries, consumeEditor);
    this.saved = entries;
  }
  reconcileOutbox(): void {
    const remaining = this.saved.filter((entry) => this.model.pending.has(entry.requestId));
    if (remaining.length === this.saved.length) {
      return;
    }
    try {
      this.save(remaining);
    } catch (error) {
      runInAction(() => {
        this.model.commandError = this.data.describeError(error);
      });
    }
  }
  stage(
    content: SubmitItem,
    submitOnly: boolean,
    requestId: string,
    consumeEditor: boolean,
  ): boolean {
    if (!this.data.sending) {
      return false;
    }
    this.restorePending();
    if (!this.restored) {
      return false;
    }
    try {
      const entries = this.saved.filter((entry) => entry.requestId !== requestId);
      this.save([...entries, { requestId, item: content, submitOnly }], consumeEditor);
      return true;
    } catch (error) {
      runInAction(() => {
        this.model.commandError = this.data.describeError(error);
      });
      return false;
    }
  }
  private persist(pending: PendingMessageModel): void {
    this.save([
      ...this.saved.filter((entry) => entry.requestId !== pending.key),
      { requestId: pending.key, item: pending.content, submitOnly: pending.submitOnly },
    ]);
  }
  private acknowledge(pending: PendingMessageModel): void {
    try {
      this.save(this.saved.filter((entry) => entry.requestId !== pending.key));
    } catch (error) {
      runInAction(() => {
        this.model.commandError = this.data.describeError(error);
      });
    }
  }

  private async steer(pending: PendingMessageModel): Promise<boolean> {
    if (!this.data.sending?.steer) {
      return false;
    }
    const { text, files, paths } = pending.content;
    try {
      const { message } = await this.data.sending.steer({ text, files, paths });
      this.acknowledge(pending);
      runInAction(() => {
        pending.messageId = message.messageId;
        reconcilePending(this.model);
      });
      return true;
    } catch (error) {
      if (error instanceof DaemonRequestError && error.code === StatusCode.agentNoRunningTurn) {
        return false;
      }
      throw error;
    }
  }

  private async submit(pending: PendingMessageModel): Promise<void> {
    if (!this.data.sending) {
      return;
    }
    const { submission, queue, turn } = await this.data.sending.submit(
      pending.content,
      pending.key,
    );
    this.acknowledge(pending);
    runInAction(() => {
      if (turn) {
        this.model.submittedTurnId = turn.turnId;
      }
      if (queue.revision >= this.model.queue.revision) {
        writeSubmission(this.model, submission);
        writeQueue(this.model, queue);
      }
      if (submission.status !== 'attached') {
        this.model.pending.delete(pending.key);
      } else {
        pending.submissionId = submission.submissionId;
        pending.messageId = submission.messageId;
        reconcilePending(this.model);
      }
    });
  }

  async resend(target: { pendingKey: string } | { turnId: string }): Promise<void> {
    if ('pendingKey' in target) {
      const pending = this.model.pending.get(target.pendingKey);
      if (
        pending &&
        (pending.status === 'failed' || (pending.status === 'uncertain' && pending.submitOnly))
      ) {
        runInAction(() => {
          this.model.pending.delete(pending.key);
        });
        await this.send(pending.content, pending.submitOnly, pending.key);
      }
      return;
    }
    const turn = this.model.turns.get(target.turnId);
    if (turn?.turn.status !== 'failed' || turn.itemIds.length) {
      return;
    }
    for (const id of turn.messageIds) {
      const message = this.model.messages.get(id)?.message;
      if (message?.role === 'user' && !message.steered) {
        await this.send({ text: message.text, files: message.files, paths: message.paths }, true);
        return;
      }
    }
  }

  async interrupt(expectedTurnId = this.model.activeTurnId): Promise<void> {
    if (!this.data.interrupting) {
      return;
    }
    const turnId = this.model.activeTurnId;
    if (!turnId || turnId !== expectedTurnId) {
      return;
    }
    const turn = this.model.turns.get(turnId);
    if (this.model.stoppingTurnId === turnId) {
      return;
    }
    this.earlyStopError = undefined;
    runInAction(() => {
      this.model.stoppingTurnId = turnId;
      if (turn) {
        turn.stopping = true;
        turn.stopError = undefined;
      }
    });
    try {
      await this.data.interrupting.interruptTurn(turnId);
    } catch (error) {
      if (this.model.stoppingTurnId !== turnId) {
        return;
      }
      const reason = this.data.describeError(error);
      runInAction(() => {
        this.model.stoppingTurnId = undefined;
        const current = this.model.turns.get(turnId);
        if (current?.turn.status === 'running') {
          current.stopping = false;
          current.stopError = reason;
        } else if (!current) {
          this.earlyStopError = { id: turnId, error: reason };
          this.model.commandError = reason;
        }
      });
    }
  }

  submittedTurn(turnId: string): void {
    runInAction(() => {
      this.model.submittedTurnId = turnId;
    });
  }

  updateInterruptState(): void {
    if (this.model.stoppingTurnId) {
      const turn = this.model.turns.get(this.model.stoppingTurnId);
      if (turn?.turn.status === 'running') {
        turn.stopping = true;
      } else if (turn) {
        this.model.stoppingTurnId = undefined;
      }
    }
    const failure = this.earlyStopError;
    const turn = failure && this.model.turns.get(failure.id);
    if (turn) {
      if (turn.turn.status === 'running') {
        turn.stopError = failure.error;
      }
      this.earlyStopError = undefined;
    }
  }

  async answer(interactionId: string, answer: Answer): Promise<'closed' | undefined> {
    const interaction = this.model.interactions.get(interactionId);
    if (
      !interaction?.canRespond ||
      this.model.answering ||
      this.model.sending ||
      this.model.sync.status !== 'live'
    ) {
      return;
    }
    runInAction(() => {
      interaction.answering = true;
      interaction.error = undefined;
    });
    try {
      await this.data.answerInteraction(interactionId, answer);
    } catch (error) {
      return runInAction(() => {
        if (!interaction.canRespond) {
          return;
        }
        const failure = this.data.describeError(error);
        interaction.answering = false;
        interaction.error = failure;
        const closed =
          failure.code === StatusCode.interactionNotPending ||
          failure.code === StatusCode.agentSessionInteractionNotPending ||
          failure.code === StatusCode.issueInteractionNotPending;
        if (closed) {
          interaction.closed = true;
          interaction.questionDraft.clear();
          interaction.questionIndex = 0;
        }
        return closed ? 'closed' : undefined;
      });
    }
    return undefined;
  }

  async updateQueue(action: QueueAction, revision?: number): Promise<boolean> {
    const queueSource = this.data.queue;
    if (!queueSource || this.model.queueUpdating || this.model.stoppingTurnId) {
      return false;
    }
    runInAction(() => {
      this.model.queueUpdating = true;
    });
    let applied = false;
    await this.run(async () => {
      try {
        const queue = await queueSource.updateQueue(action, revision ?? this.model.queue.revision);
        runInAction(() => {
          // A newer event may already have attached or edited the node. Never roll it back.
          const submission =
            'submissionId' in action && this.model.submissions.get(action.submissionId);
          if (
            action.type === 'replace' &&
            submission &&
            submission.status === 'queued' &&
            this.model.queue.revision < queue.revision
          ) {
            writeSubmission(this.model, { ...submission, item: action.item });
          }
          writeQueue(this.model, queue);
        });
      } catch (error) {
        applied = await this.reconcileQueueFailure(queueSource, error, action, revision);
        return;
      }
      applied = true;
    }).finally(() => {
      runInAction(() => {
        this.model.queueUpdating = false;
      });
    });
    return applied;
  }

  private async reconcileQueueFailure(
    queueSource: NonNullable<ISessionSource['queue']>,
    error: unknown,
    action: QueueAction,
    revision?: number,
  ): Promise<boolean> {
    const conflict =
      error instanceof DaemonRequestError && error.code === StatusCode.agentQueueRevisionMismatch;
    if (!conflict && action.type !== 'replace') {
      throw error;
    }
    try {
      this.applyQueueSnapshot(await queueSource.getQueue());
    } catch (cause) {
      throw new AggregateError([error, cause], this.data.describeError(error).message);
    }
    if (action.type === 'replace' && this.queueEditWasApplied(action, revision)) {
      return true;
    }
    if (!conflict || revision !== undefined) {
      throw error;
    }
    if (action.type === 'remove' && !this.model.queue.submissionIds.includes(action.submissionId)) {
      return false;
    }
    const queue = await queueSource.updateQueue(action, this.model.queue.revision);
    runInAction(() => writeQueue(this.model, queue));
    return true;
  }

  private queueEditWasApplied(
    action: Extract<QueueAction, { type: 'replace' }>,
    revision?: number,
  ): boolean {
    const current = this.model.submissions.get(action.submissionId);
    return (
      revision !== undefined &&
      this.model.queue.revision > revision &&
      Boolean(current && current.status !== 'removed' && sameSubmitItem(current.item, action.item))
    );
  }

  private applyQueueSnapshot(
    latest: Awaited<ReturnType<NonNullable<ISessionSource['queue']>['getQueue']>>,
  ): void {
    runInAction(() => {
      if (latest.queue.revision >= this.model.queue.revision) {
        for (const submission of latest.submissions) {
          writeSubmission(this.model, submission);
        }
        writeQueue(this.model, latest.queue);
        reconcilePending(this.model);
      }
    });
  }

  moveQueued(submissionId: string, targetId: string, revision: number): void {
    if (!this.data.queue) {
      return;
    }
    const original = [...this.model.queue.submissionIds];
    const order = original.filter(
      (id) => this.model.submissions.get(id)?.item.kind !== 'delegation',
    );
    const start = order.indexOf(submissionId);
    const end = order.indexOf(targetId);
    if (this.model.queue.revision !== revision || start < 0 || end < 0) {
      runInAction(() => {
        this.model.commandError = {
          message: conversationCoreMessages.t('queueUpdatedReorder'),
        };
      });
      return;
    }
    if (start !== end) {
      order.splice(start, 1);
      order.splice(end, 0, submissionId);
      let index = 0;
      const merged = original.map((id) =>
        this.model.submissions.get(id)?.item.kind === 'delegation' ? id : (order[index++] ?? id),
      );
      void this.updateQueue({ type: 'reorder', submissionIds: merged }, revision);
    }
  }

  async run(command: () => Promise<void>): Promise<void> {
    runInAction(() => {
      this.model.commandError = undefined;
    });
    try {
      await command();
    } catch (error) {
      runInAction(() => {
        this.model.commandError = this.data.describeError(error);
      });
    }
  }
}
