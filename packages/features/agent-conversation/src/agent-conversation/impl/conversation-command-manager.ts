import { Disposable } from '@batonai/bedrock/dispose';
import {
  type Answer,
  IAgentConversationDataService,
  IConversationDraftDataService,
  type QueueAction,
  type SubmitItem,
} from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeError, isDefinitiveRejection } from '../../common/conversation-error';
import { conversationCoreMessages } from '../../common/i18n';
import type { ConversationError } from '../agent-conversation.interface';
import { reconcilePending, writeQueue, writeSubmission } from './apply-event';
import type { ConversationModel } from './conversation-model';
import { PendingMessageModel } from './pending-message-model';

export class ConversationCommandManager extends Disposable {
  static readonly deps = [IAgentConversationDataService, IConversationDraftDataService] as const;
  private submittedTurnId?: string;
  private stoppingTurnId?: string;
  private earlyStopError?: { id: string; error: ConversationError };
  private restored = false;
  private compacting = false;
  private compactRequest?: string;

  constructor(
    private readonly id: string,
    private readonly model: ConversationModel,
    private readonly data: IAgentConversationDataService,
    private readonly drafts: IConversationDraftDataService,
  ) {
    super();
  }

  restorePending(): void {
    if (this.restored) {
      return;
    }
    this.restored = true;
    try {
      const { pending } = this.drafts.read(this.id);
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
        this.model.commandError = describeError(error);
      });
    }
  }

  async send(
    content: SubmitItem,
    submitOnly = false,
    requestId: string = crypto.randomUUID(),
    staged = false,
  ): Promise<void> {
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
        pending.status = isDefinitiveRejection(error) ? 'failed' : 'uncertain';
        pending.error = describeError(error);
      });
    }
  }

  private persist(pending: PendingMessageModel): void {
    this.drafts.stage(
      this.id,
      {
        requestId: pending.key,
        item: pending.content,
        submitOnly: pending.submitOnly,
      },
      false,
    );
  }

  private acknowledge(pending: PendingMessageModel): void {
    try {
      this.drafts.acknowledge(this.id, pending.key);
    } catch (error) {
      runInAction(() => {
        this.model.commandError = describeError(error);
      });
    }
  }

  private async steer(pending: PendingMessageModel): Promise<boolean> {
    const { text, files, paths } = pending.content;
    try {
      const { message } = await this.data.steer(this.id, { text, files, paths });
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
    const { submission, queue, turn } = await this.data.submit(
      this.id,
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
      await this.data.interruptTurn(this.id, turnId);
    } catch (error) {
      this.stoppingTurnId = undefined;
      const reason = describeError(error);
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

  async compact(): Promise<boolean> {
    if (this.compacting) {
      return false;
    }
    this.compacting = true;
    const key = this.compactRequest ?? crypto.randomUUID();
    this.compactRequest = key;
    let accepted = false;
    try {
      await this.run(async () => {
        this.submittedTurnId = await this.data.compactConversation(this.id, key);
        this.compactRequest = undefined;
        accepted = true;
      });
      return accepted;
    } finally {
      this.compacting = false;
    }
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
      await this.data.answerInteraction(this.id, interactionId, answer);
    } catch (error) {
      runInAction(() => {
        interaction.answering = false;
        interaction.error = describeError(error);
      });
    }
  }

  async updateQueue(action: QueueAction, revision?: number): Promise<boolean> {
    let applied = false;
    await this.run(async () => {
      try {
        const queue = await this.data.updateQueue(
          this.id,
          action,
          revision ?? this.model.queue.revision,
        );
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
        const latest = await this.data.getQueue(this.id);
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
        const queue = await this.data.updateQueue(this.id, action, this.model.queue.revision);
        runInAction(() => writeQueue(this.model, queue));
      }
      applied = true;
    });
    return applied;
  }

  moveQueued(submissionId: string, targetId: string, revision: number): void {
    const order = [...this.model.queue.submissionIds];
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
      void this.updateQueue({ type: 'reorder', submissionIds: order }, revision);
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
        this.model.commandError = describeError(error);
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
