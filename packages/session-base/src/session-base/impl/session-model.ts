import type { Queue, Submission, TurnNavigationEntry } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type {
  ISessionModel,
  SessionError,
  SessionFeedback,
  SyncState,
} from '../session-base.interface';
import type { InteractionModel } from './interaction-model';
import type { ItemModel } from './item-model';
import type { MessageModel } from './message-model';
import type { PendingMessageModel } from './pending-message-model';
import type { TurnModel } from './turn-model';

export class SessionModel implements ISessionModel {
  loadingOlder = false;
  seq = 0;
  turnIds: string[] = [];
  recentTurnStart = 0;
  navigationEntries = new Map<number, TurnNavigationEntry>();
  turns = new Map<string, TurnModel>();
  items = new Map<string, ItemModel>();
  messages = new Map<string, MessageModel>();
  interactions = new Map<string, InteractionModel>();
  submissions = new Map<string, Submission>();
  queue: Queue = { revision: 0, paused: false, submissionIds: [] };
  hasOlderTurns = false;
  sync: SyncState = { status: 'loading' };
  pending = new Map<string, PendingMessageModel>();
  commandError?: SessionError;
  submittedTurnId?: string;
  stoppingTurnId: string | undefined = undefined;
  queueUpdating = false;
  steerSupported = false;
  olderError?: SessionError;
  selectedQuestionId: string | undefined = undefined;

  constructor(
    readonly capabilities: import('../session-base.interface').SessionCapabilities = {
      send: false,
      steer: false,
      interrupt: false,
      queue: false,
      navigation: false,
    },
    readonly feedback?: SessionFeedback,
  ) {
    makeAutoObservable(this, {
      seq: false,
      feedback: false,
      turnIds: observable.shallow,
      navigationEntries: observable.shallow,
      turns: observable.shallow,
      items: observable.shallow,
      messages: observable.shallow,
      interactions: observable.shallow,
      submissions: observable.shallow,
      queue: observable.ref,
      sync: observable.ref,
      pending: observable.shallow,
      commandError: observable.ref,
      olderError: observable.ref,
    });
  }

  get activeTurnId(): string | undefined {
    const running = this.turnIds.findLast((id) => this.turns.get(id)?.turn.status === 'running');
    return (
      running ??
      (this.submittedTurnId && !this.turns.has(this.submittedTurnId)
        ? this.submittedTurnId
        : undefined)
    );
  }

  get sending(): boolean {
    return [...this.pending.values()].some(
      (entry) => entry.status === 'sending' && !entry.messageId,
    );
  }

  get latestTurn() {
    const id = this.turnIds.at(-1);
    return id ? this.turns.get(id) : undefined;
  }

  get pendingApprovalIds(): string[] {
    return [...this.interactions.values()]
      .filter(
        ({ interaction, closed }) =>
          interaction.kind === 'approval' && interaction.status === 'pending' && !closed,
      )
      .map(({ interaction }) => interaction.interactionId);
  }

  get hasPendingInteractions(): boolean {
    return [...this.interactions.values()].some(
      ({ interaction }) => interaction.status === 'pending',
    );
  }

  get pendingQuestionIds(): string[] {
    return [...this.interactions.values()]
      .filter(({ interaction, canRespond }) => {
        const { request } = interaction;
        return canRespond && 'questions' in request && request.questions.length > 0;
      })
      .map(({ interaction }) => interaction.interactionId);
  }

  get answering(): boolean {
    return [...this.interactions.values()].some(({ answering }) => answering);
  }

  get activeQuestionId(): string | undefined {
    const ids = this.pendingQuestionIds;
    return (
      ids.find((id) => id === this.selectedQuestionId) ??
      ids.find((id) => !this.interactions.get(id)?.interaction.detached)
    );
  }

  get queueErrorMessage(): string | undefined {
    return this.queue.reason && this.feedback?.queueError(this.queue.reason.code);
  }

  get orderedTurnIds(): readonly string[] {
    return this.turnIds.slice();
  }

  get recentTurnIds(): readonly string[] {
    return this.turnIds.filter(
      (id) => (this.turns.get(id)?.turn.index ?? 0) >= this.recentTurnStart,
    );
  }
}
