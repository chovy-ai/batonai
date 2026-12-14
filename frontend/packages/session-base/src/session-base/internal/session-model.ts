import type {
  ConversationReference,
  FileRef,
  Interaction,
  PathRef,
  Queue,
  Submission,
  TurnContent,
  TurnNavigationEntry,
} from '@batonai/data-service';
import type { AssistantCitation } from '@batonai/ui/components';
import { makeAutoObservable } from 'mobx';
import type {
  ISessionModel,
  PendingFileUpload,
  SessionDraftState,
  TimelineEntry,
  TimelineFindMatch,
} from '../contract/session-base.interface';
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
  draftText = '';
  quote?: string = undefined;
  citations: AssistantCitation[] = [];
  editingCitationId?: string = undefined;
  messageCitations: Record<string, readonly AssistantCitation[]> = {};
  messageDisplayText: Record<string, string> = {};
  loadedChangeDiffs: Record<string, string> = {};
  attachments: FileRef[] = [];
  pendingUploads: PendingFileUpload[] = [];
  paths: PathRef[] = [];
  references: ConversationReference[] = [];
  pastedFileIds: string[] = [];
  pastedTextByFileId: Record<string, string> = {};
  editingSubmissionId?: string = undefined;
  isSending = false;
  savedBeforeEdit?: SessionDraftState = undefined;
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

  get turnNavigation(): readonly TurnNavigationEntry[] {
    return this.remoteTurnNavigation ?? deriveTurnNavigation(this.turns);
  }

  get findMatches(): readonly TimelineFindMatch[] {
    return computeFindMatches(this.timelineEntries, this.findQuery);
  }

  get findMatchIds(): readonly string[] {
    return this.findMatches.map((match) => match.entryId);
  }

  get canSend(): boolean {
    return (
      this.draftText.trim().length > 0 ||
      this.attachments.length > 0 ||
      this.paths.length > 0 ||
      this.references.length > 0 ||
      this.citations.length > 0 ||
      Boolean(this.quote)
    );
  }
}
