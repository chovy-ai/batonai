import { Disposable } from '@batonai/bedrock/dispose';
import { type Answer, IDelegationDataService } from '@batonai/data-service';
import type { IDaemonSubscription } from '@batonai/infra';
import { runInAction } from 'mobx';
import { ISessionService } from '../../session';
import type { ConversationModel } from './conversation-model';

export class DelegationManager extends Disposable {
  static readonly deps = [IDelegationDataService, ISessionService] as const;
  private subscription?: IDaemonSubscription;

  constructor(
    private readonly state: ConversationModel,
    private readonly delegationData: IDelegationDataService,
    private readonly sessionBase: ISessionService,
  ) {
    super();
  }

  start(): void {
    if (this.subscription) {
      return;
    }
    this.subscription = this._register(
      this.delegationData.subscribe((push) => {
        if (push.type === 'delegation_task.updated' && this.state.conversationId) {
          const belongsToConversation =
            push.task.parent.id === this.state.conversationId ||
            push.task.rootSessionId === this.state.conversationId;
          if (belongsToConversation) {
            runInAction(() => {
              const idx = this.state.subtasks.findIndex((item) => item.taskId === push.task.taskId);
              if (idx >= 0) {
                this.state.subtasks[idx] = push.task;
              } else {
                this.state.subtasks.push(push.task);
              }
            });
          }
        }
      }),
    );
  }

  async refreshSubtasks(): Promise<void> {
    const sessionKey = this.state.sessionKey;
    if (!sessionKey) {
      return;
    }
    const sessionModel = this.sessionBase.session(sessionKey);
    const ids = new Set<string>();
    for (const entry of sessionModel?.timelineEntries ?? []) {
      if (entry.kind === 'delegation' && entry.item.sessionId) {
        ids.add(entry.item.sessionId);
      } else if (entry.kind === 'delegation_group') {
        for (const item of entry.items) {
          if (item.sessionId) {
            ids.add(item.sessionId);
          }
        }
      }
    }
    if (ids.size === 0) {
      return;
    }
    try {
      const tasks = await this.delegationData.getTasks([...ids]);
      runInAction(() => {
        this.state.subtasks = [...tasks];
      });
    } catch {
      // Ignore transient delegation load errors.
    }
  }

  async answerSubtaskApproval(
    taskId: string,
    interactionId: string,
    status: 'approved' | 'declined',
    scope: 'once' | 'session' | 'root_session' = 'once',
  ): Promise<void> {
    await this.delegationData.answerApproval(taskId, interactionId, status, scope);
  }

  async answerSubtaskQuestion(
    taskId: string,
    interactionId: string,
    answer: Answer,
  ): Promise<void> {
    await this.delegationData.answerQuestion(taskId, interactionId, answer);
  }

  getSubtaskStatus(targetId?: string): 'waiting' | 'running' | 'idle' {
    if (!targetId) {
      if (this.state.waitingSubtasks.length > 0) {
        return 'waiting';
      }
      const running = this.state.subtasks.some(
        (item) => item.status === 'running' || item.status === 'queued',
      );
      return running ? 'running' : 'idle';
    }
    const task = this.state.subtasks.find((item) => item.owner.id === targetId);
    if (task?.interaction?.status === 'pending') {
      return 'waiting';
    }
    return task?.status === 'running' || task?.status === 'queued' ? 'running' : 'idle';
  }
}
