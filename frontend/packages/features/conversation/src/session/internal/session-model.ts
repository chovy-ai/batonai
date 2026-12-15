import type {
  Interaction,
  Queue,
  Submission,
  TurnContent,
  TurnNavigationEntry,
} from '@batonai/data-service';
import {
  type AssistantCitation,
  type ParsedTodoItem,
  parseTodoWriteInput,
} from '@batonai/ui/components';
import { makeAutoObservable } from 'mobx';
import type {
  ISessionModel,
  TimelineEntry,
  TimelineFindMatch,
} from '../contract/session.interface';
import {
  buildTimelineEntries,
  computeFindMatches,
  deriveTurnNavigation,
  extractPendingInteractions,
} from './timeline-builder';

const EMPTY_QUEUE: Queue = {
  revision: 0,
  paused: false,
  submissionIds: [],
};

export class SessionModel implements ISessionModel {
  readonly key: string;
  loading = false;
  error?: string = undefined;
  cwd = '';
  turns: TurnContent[] = [];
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
    makeAutoObservable(this);
  }

  get activeTurnId(): string | undefined {
    const running = [...this.turns].reverse().find((item) => item.turn.status === 'running');
    return running?.turn.turnId;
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
    return extractPendingInteractions(this.turns);
  }

  get timelineEntries(): readonly TimelineEntry[] {
    return buildTimelineEntries(this.turns);
  }

  get latestTodos(): readonly ParsedTodoItem[] {
    const entries = this.timelineEntries;
    for (let i = entries.length - 1; i >= 0; i--) {
      const entry = entries[i];
      if (entry?.kind !== 'work_group') {
        continue;
      }
      for (let j = entry.items.length - 1; j >= 0; j--) {
        const item = entry.items[j];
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
    return this.remoteTurnNavigation ?? deriveTurnNavigation(this.turns);
  }

  get findMatches(): readonly TimelineFindMatch[] {
    return computeFindMatches(this.timelineEntries, this.findQuery);
  }

  get findMatchIds(): readonly string[] {
    return this.findMatches.map((match) => match.entryId);
  }
}
