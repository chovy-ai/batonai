import type {
  Interaction,
  Message,
  Queue,
  Submission,
  TurnNavigationEntry,
} from '@batonai/data-service';
import {
  type AssistantCitation,
  type ParsedTodoItem,
  parseTodoWriteInput,
} from '@batonai/ui/components';
import { makeAutoObservable, observable } from 'mobx';
import type {
  ISessionModel,
  ISessionTurnModel,
  TimelineEntry,
  TimelineFindMatch,
} from '../contract/session.interface';
import type { SessionItemModel } from './session-item-model';
import type { SessionTurnModel } from './session-turn-model';

const EMPTY_QUEUE: Queue = {
  revision: 0,
  paused: false,
  submissionIds: [],
};

function countOccurrences(haystack: string, needle: string): number {
  const lower = haystack.toLowerCase();
  let count = 0;
  let pos = 0;
  while (pos <= lower.length) {
    const idx = lower.indexOf(needle, pos);
    if (idx < 0) {
      break;
    }
    count += 1;
    pos = idx + needle.length;
  }
  return count;
}

function entrySearchableText(entry: TimelineEntry): string {
  switch (entry.kind) {
    case 'user_message':
      return entry.message.text;
    case 'assistant_text':
      return entry.item.text ?? '';
    case 'work_group':
      return entry.items
        .map((item) =>
          [
            item.text ?? '',
            item.command ?? '',
            item.output ?? '',
            item.tool ?? '',
            item.error?.msg ?? '',
          ].join('\n'),
        )
        .join('\n');
    case 'delegation':
      return entry.item.text ?? entry.item.provider ?? '';
    case 'delegation_group':
      return entry.items.map((item) => item.text ?? item.provider ?? '').join('\n');
    case 'compaction':
      return entry.item.text ?? '';
    case 'error':
      return entry.reason?.msg ?? entry.item?.text ?? '';
    case 'interaction':
      return JSON.stringify(entry.interaction.request);
  }
}

export class SessionModel implements ISessionModel {
  readonly key: string;
  loading = false;
  error?: string = undefined;
  cwd = '';
  turnIds: string[] = [];
  readonly turnsById = new Map<string, SessionTurnModel>();
  readonly messagesById = new Map<string, Message>();
  readonly itemsById = new Map<string, SessionItemModel>();
  readonly interactionsById = new Map<string, Interaction>();
  hasOlderTurns = false;
  loadingOlder = false;
  queue: Queue = { ...EMPTY_QUEUE };
  submissions: Submission[] = [];
  messageCitations: Record<string, readonly AssistantCitation[]> = {};
  messageDisplayText: Record<string, string> = {};
  loadedChangeDiffs: Record<string, string> = {};
  findOpen = false;
  findQuery = '';
  activeFindIndex = 0;
  findFocusRequestId = 0;
  remoteTurnNavigation?: readonly TurnNavigationEntry[] = undefined;

  constructor(key: string) {
    this.key = key;
    makeAutoObservable(this, {
      turnIds: observable.shallow,
      turnsById: observable.shallow,
      messagesById: observable.shallow,
      itemsById: observable.shallow,
      interactionsById: observable.shallow,
      queue: observable.ref,
      submissions: observable.ref,
      messageCitations: observable.shallow,
      messageDisplayText: observable.shallow,
      loadedChangeDiffs: observable.shallow,
      remoteTurnNavigation: observable.ref,
    });
  }

  get turns(): readonly ISessionTurnModel[] {
    const out: ISessionTurnModel[] = [];
    for (const id of this.turnIds) {
      const turn = this.turnsById.get(id);
      if (turn) {
        out.push(turn);
      }
    }
    return out;
  }

  get activeTurnId(): string | undefined {
    for (let i = this.turnIds.length - 1; i >= 0; i -= 1) {
      const id = this.turnIds[i];
      const turn = id ? this.turnsById.get(id) : undefined;
      if (turn?.turn.status === 'running') {
        return turn.turnId;
      }
    }
    return undefined;
  }

  get isRunning(): boolean {
    return this.activeTurnId !== undefined;
  }

  get queuedSubmissions(): readonly Submission[] {
    const byId = new Map(this.submissions.map((item) => [item.submissionId, item]));
    return this.queue.submissionIds
      .map((id) => byId.get(id))
      .filter((item): item is Submission => item !== undefined && item.status === 'queued');
  }

  get pendingInteractions(): readonly Interaction[] {
    const pending: Interaction[] = [];
    for (const turn of this.turns) {
      for (const interaction of turn.interactions) {
        if (interaction.status === 'pending') {
          pending.push(interaction);
        }
      }
    }
    return pending;
  }

  get timelineEntries(): readonly TimelineEntry[] {
    const entries: TimelineEntry[] = [];
    for (const turn of this.turns) {
      for (const entry of turn.timelineEntries) {
        entries.push(entry);
      }
    }
    return entries.map((entry, index) => {
      if (entry.kind !== 'user_message') {
        return entry;
      }
      const prev = entries[index - 1];
      const next = entries[index + 1];
      const groupedWithPrevious = prev?.kind === 'user_message';
      const groupedWithNext = next?.kind === 'user_message';
      const continuesSteer =
        groupedWithPrevious && Boolean(entry.message.steered) && Boolean(prev.message.steered);
      if (!groupedWithPrevious && !groupedWithNext) {
        return entry;
      }
      return {
        ...entry,
        groupedWithPrevious,
        groupedWithNext,
        continuesSteer,
      };
    });
  }

  get latestTodos(): readonly ParsedTodoItem[] {
    for (let i = this.turnIds.length - 1; i >= 0; i -= 1) {
      const turnId = this.turnIds[i];
      const turn = turnId ? this.turnsById.get(turnId) : undefined;
      if (!turn) {
        continue;
      }
      for (let j = turn.itemIds.length - 1; j >= 0; j -= 1) {
        const itemId = turn.itemIds[j];
        const item = itemId ? this.itemsById.get(itemId) : undefined;
        if (item?.kind === 'tool_call' && item.tool === 'TodoWrite') {
          const parsed = parseTodoWriteInput(item.input);
          if (parsed && parsed.length > 0) {
            return parsed;
          }
        }
      }
    }
    return [];
  }

  get turnNavigation(): readonly TurnNavigationEntry[] {
    if (this.remoteTurnNavigation) {
      return this.remoteTurnNavigation;
    }
    return this.turns.map((turnModel) => {
      const firstUser = turnModel.messages.find((msg) => msg.role === 'user');
      return {
        turnId: turnModel.turn.turnId,
        index: turnModel.turn.index,
        preview: (firstUser?.text ?? '').trim().slice(0, 80),
      };
    });
  }

  get findMatches(): readonly TimelineFindMatch[] {
    const normalized = this.findQuery.trim().toLowerCase();
    if (!normalized) {
      return [];
    }
    const matches: TimelineFindMatch[] = [];
    for (const entry of this.timelineEntries) {
      const count = countOccurrences(entrySearchableText(entry), normalized);
      for (let occurrence = 0; occurrence < count; occurrence += 1) {
        matches.push({ entryId: entry.id, occurrence });
      }
    }
    return matches;
  }

  get findMatchIds(): readonly string[] {
    return this.findMatches.map((match) => match.entryId);
  }
}
