import { Disposable } from '@batonai/bedrock/dispose';
import { type Answer, IAgentConversationDataService, type SubmitItem } from '@batonai/data-service';
import { DaemonRequestError, StatusCode } from '@batonai/infra';
import { runInAction } from 'mobx';
import { describeError } from '../../common/conversation-error';
import type { ConversationError } from '../agent-conversation.interface';
import { reconcilePending, writeQueue } from './apply-event';
import type { ConversationModel } from './conversation-model';
import { PendingMessageModel } from './pending-message-model';

export class ConversationCommandManager extends Disposable {
  static readonly deps = [IAgentConversationDataService] as const;
  private submittedTurnId?: string;
  private stoppingTurnId?: string;
  private earlyStopError?: { id: string; error: ConversationError };

  constructor(
    private readonly id: string,
    private readonly model: ConversationModel,
    private readonly data: IAgentConversationDataService,
  ) {
    super();
  }

  async send(content: SubmitItem, submitOnly = false): Promise<void> {
    const pending = new PendingMessageModel(crypto.randomUUID(), content);
    runInAction(() => {
      this.model.pending.set(pending.key, pending);
    });
    try {
      if (!submitOnly && this.runningTurnId) {
        const steered = await this.steer(pending);
        if (steered) {
          return;
        }
      }
      await this.submit(pending);
    } catch (error) {
      runInAction(() => {
        pending.status = 'failed';
        pending.error = describeError(error);
      });
    }
  }

  private async steer(pending: PendingMessageModel): Promise<boolean> {
    const { text, files, paths } = pending.content;
    try {
      const { message } = await this.data.steer(this.id, { text, files, paths });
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
    const { submission, queue, turn } = await this.data.submit(this.id, pending.content);
    if (turn) {
      this.submittedTurnId = turn.turnId;
    }
    runInAction(() => {
      if (queue.revision >= this.model.queue.revision) {
        this.model.submissions.set(submission.submissionId, submission);
        writeQueue(this.model, queue);
      }
      if (submission.status === 'queued') {
        this.model.pending.delete(pending.key);
      } else {
        pending.submissionId = submission.submissionId;
        pending.messageId = submission.messageId;
        reconcilePending(this.model);
      }
    });
  }

  resend(target: { pendingKey: string } | { turnId: string }): void {
    if ('pendingKey' in target) {
      const pending = this.model.pending.get(target.pendingKey);
      if (pending?.status === 'failed') {
        runInAction(() => {
          this.model.pending.delete(pending.key);
        });
        void this.send(pending.content);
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
        void this.send({ text: message.text, files: message.files, paths: message.paths }, true);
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

  async updateQueue(
    action: Parameters<IAgentConversationDataService['updateQueue']>[1],
  ): Promise<void> {
    await this.run(async () => {
      try {
        const queue = await this.data.updateQueue(this.id, action, this.model.queue.revision);
        runInAction(() => writeQueue(this.model, queue));
      } catch (error) {
        if (
          !(error instanceof DaemonRequestError) ||
          error.code !== StatusCode.queueRevisionMismatch
        ) {
          throw error;
        }
        const latest = await this.data.getQueue(this.id);
        runInAction(() => {
          if (latest.queue.revision >= this.model.queue.revision) {
            for (const submission of latest.submissions) {
              this.model.submissions.set(submission.submissionId, submission);
            }
            writeQueue(this.model, latest.queue);
          }
        });
        const queue = await this.data.updateQueue(this.id, action, this.model.queue.revision);
        runInAction(() => writeQueue(this.model, queue));
      }
    });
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
