import type {
  ConversationSummary,
  Queue,
  Submission,
  TurnNavigationEntry,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import { queueErrorMessage } from '../../common/conversation-error';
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

  get queueErrorMessage(): string | undefined {
    return this.queue.reason && queueErrorMessage(this.queue.reason.code);
  }

  get delegationSources(): ReadonlyMap<string, string> {
    const sources = new Map<string, string>();
    let titles: ReadonlyMap<string, string | undefined> | undefined;
    for (const [messageId, { message }] of this.messages) {
      if (message.kind !== 'delegation') {
        continue;
      }
      titles ??= delegationTitles(this.items.values());
      const child =
        this.submissions.get(message.submissionId)?.item.childConversationId ??
        childByTitle(titles, message.text);
      if (child) {
        sources.set(messageId, child);
      }
    }
    return sources;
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

/** Maps each loaded delegation title to its conversation; a title used twice maps to undefined. */
function delegationTitles(items: Iterable<ItemModel>): Map<string, string | undefined> {
  const titles = new Map<string, string | undefined>();
  for (const { kind, text, data } of items) {
    const child = data.owner?.id;
    if (kind !== 'delegation' || !text || !child) {
      continue;
    }
    titles.set(text, titles.has(text) && titles.get(text) !== child ? undefined : child);
  }
  return titles;
}

/**
 * The daemon writes wake messages as 子任务「<title>」<outcome> and keeps the child only on the
 * submission, which is dropped once a reload no longer returns it. Match the title only when one
 * loaded delegation has it.
 */
function childByTitle(
  titles: ReadonlyMap<string, string | undefined>,
  text: string,
): string | undefined {
  let match: string | undefined;
  for (const [title, child] of titles) {
    if (text.startsWith(`子任务「${title}」`)) {
      if (!child || (match && match !== child)) {
        return undefined;
      }
      match = child;
    }
  }
  return match;
}
