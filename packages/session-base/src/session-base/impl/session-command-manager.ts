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
import type { ISessionSource, SessionError } from '../session-base.interface';
import { reconcilePending, writeQueue, writeSubmission } from './apply-event';
import { PendingMessageModel } from './pending-message-model';
import type { SessionModel } from './session-model';

export class SessionCommandManager extends Disposable {
  static readonly deps = [] as const;
  private submittedTurnId?: string;
  private stoppingTurnId?: string;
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
      if (!submitOnly && this.runningTurnId) {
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
    if (turn) {
      this.submittedTurnId = turn.turnId;
    }
    runInAction(() => {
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

  async interrupt(): Promise<void> {
    if (!this.data.interrupting) {
      return;
    }
    const turnId = this.runningTurnId;
    if (!turnId) {
      return;
    }
    const turn = this.model.turns.get(turnId);
    if (this.stoppingTurnId === turnId) {
      return;
    }
    this.stoppingTurnId = turnId;
    this.earlyStopError = undefined;
    runInAction(() => {
      if (turn) {
        turn.stopping = true;
        turn.stopError = undefined;
      }
    });
    try {
      await this.data.interrupting.interruptTurn(turnId);
    } catch (error) {
      this.stoppingTurnId = undefined;
      const reason = this.data.describeError(error);
      runInAction(() => {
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
    this.submittedTurnId = turnId;
  }

  updateInterruptState(): void {
    if (this.stoppingTurnId) {
      const turn = this.model.turns.get(this.stoppingTurnId);
      if (turn?.turn.status === 'running') {
        turn.stopping = true;
      } else if (turn) {
        this.stoppingTurnId = undefined;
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

  async answer(interactionId: string, answer: Answer): Promise<void> {
    const interaction = this.model.interactions.get(interactionId);
    if (!interaction || interaction.answering || interaction.interaction.status !== 'pending') {
      return;
    }
    runInAction(() => {
      interaction.answering = true;
      interaction.error = undefined;
    });
    try {
      await this.data.answerInteraction(interactionId, answer);
    } catch (error) {
      runInAction(() => {
        interaction.answering = false;
        interaction.error = this.data.describeError(error);
      });
    }
  }

  async updateQueue(action: QueueAction, revision?: number): Promise<boolean> {
    const queueSource = this.data.queue;
    if (!queueSource) {
      return false;
    }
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
        if (
          !(error instanceof DaemonRequestError) ||
          error.code !== StatusCode.agentQueueRevisionMismatch
        ) {
          throw error;
        }
        const latest = await queueSource.getQueue();
        runInAction(() => {
          if (latest.queue.revision >= this.model.queue.revision) {
            for (const submission of latest.submissions) {
              writeSubmission(this.model, submission);
            }
            writeQueue(this.model, latest.queue);
            reconcilePending(this.model);
          }
        });
        if (revision !== undefined) {
          throw error;
        }
        if (
          action.type === 'remove' &&
          !this.model.queue.submissionIds.includes(action.submissionId)
        ) {
          return;
        }
        const queue = await queueSource.updateQueue(action, this.model.queue.revision);
        runInAction(() => writeQueue(this.model, queue));
      }
      applied = true;
    });
    return applied;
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

  sendQueuedNow(submissionId: string, revision: number): void {
    void this.updateQueue(
      { type: 'send_now', submissionId, expectedTurnId: this.runningTurnId },
      revision,
    );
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

  private get runningTurnId(): string | undefined {
    const running = this.model.turnIds.findLast(
      (id) => this.model.turns.get(id)?.turn.status === 'running',
    );
    if (running) {
      return running;
    }
    const submitted = this.submittedTurnId;
    return submitted && !this.model.turns.has(submitted) ? submitted : undefined;
  }
}
