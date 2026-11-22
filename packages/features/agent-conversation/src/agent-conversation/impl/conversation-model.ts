import type {
  ConversationSummary,
  Queue,
  Submission,
  TurnNavigationEntry,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import { defaultSettings } from '../../common/settings';
import type {
  ConversationError,
  IConversationModel,
  SyncState,
} from '../agent-conversation.interface';
import type { InteractionModel } from './interaction-model';
import type { ItemModel } from './item-model';
import type { MessageModel } from './message-model';
import type { PendingMessageModel } from './pending-message-model';
import type { TurnModel } from './turn-model';

export class ConversationModel implements IConversationModel {
  summary?: ConversationSummary;
  settings = defaultSettings;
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
  commandError?: ConversationError;
  olderError?: ConversationError;

  constructor() {
    makeAutoObservable(this, {
      summary: observable.ref,
      settings: observable.ref,
      seq: false,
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

  get pendingApprovalIds(): string[] {
    return [...this.interactions.values()]
      .filter(
        ({ interaction }) => interaction.kind === 'approval' && interaction.status === 'pending',
      )
      .map(({ interaction }) => interaction.interactionId);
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
