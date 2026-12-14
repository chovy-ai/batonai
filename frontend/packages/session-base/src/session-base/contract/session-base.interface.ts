import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  Answer,
  Attachment,
  ConversationEvent,
  ConversationReference,
  DelegationStatus,
  DelegationTask,
  Interaction,
  Item,
  ItemStatus,
  Message,
  Queue,
  QueueAction,
  Reason,
  Submission,
  SubmitInput,
  Turn,
  TurnContent,
  TurnNavigationEntry,
  TurnNavigationPage,
  TurnNavigationQuery,
  TurnPage,
  WorkspaceEntry,
} from '@batonai/data-service';
import type { IDaemonSubscription } from '@batonai/infra';
import type { AssistantCitation } from '@batonai/ui/components';

export type { DelegationStatus, DelegationTask };

export interface SessionSnapshot {
  readonly turns: readonly TurnContent[];
  readonly hasOlderTurns: boolean;
  readonly queue: Queue;
  readonly submissions: readonly Submission[];
  readonly lastSeq: number;
  readonly cwd?: string;
}

export interface SessionSkillSuggestion {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
}

export interface SessionDraftState {
  readonly text: string;
  readonly attachments: readonly Attachment[];
  readonly pastedResourceIds: readonly string[];
  readonly quote?: string;
  readonly citations?: readonly AssistantCitation[];
  readonly references?: readonly ConversationReference[];
}

export interface TimelineFindMatch {
  readonly entryId: string;
  readonly occurrence: number;
}

export interface PendingFileUpload {
  readonly id: string;
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
  readonly previewUrl?: string;
  readonly progress: number;
  readonly error?: string;
}

export interface SessionSource {
  loadSnapshot(signal?: AbortSignal): Promise<SessionSnapshot>;
  loadOlderTurns(beforeIndex: number, limit: number, signal?: AbortSignal): Promise<TurnPage>;
  readTurnNavigation?(
    query: TurnNavigationQuery,
    signal?: AbortSignal,
  ): Promise<TurnNavigationPage>;
  subscribe(
    receive: (events: readonly ConversationEvent[], toSeq: number) => void,
  ): IDaemonSubscription;
  submit(
    item: SubmitInput,
    clientRequestId?: string,
  ): Promise<{ submission: Submission; queue: Queue; turn?: Turn }>;
  steer(input: { text: string; attachments: Attachment[] }): Promise<{ message: Message }>;
  interruptTurn(turnId: string): Promise<void>;
  answerInteraction(interactionId: string, answer: Answer): Promise<void>;
  updateQueue(action: QueueAction, revision: number): Promise<Queue>;
  listWorkspaceDirectory?(path: string, signal?: AbortSignal): Promise<readonly WorkspaceEntry[]>;
  listSkills?(signal?: AbortSignal): Promise<readonly SessionSkillSuggestion[]>;
  runSlashCommand?(command: string): Promise<boolean>;
  readDraft?(): SessionDraftState | undefined;
  saveDraft?(draft: SessionDraftState): void;
  clearDraft?(): void;
}

export type TimelineEntry =
  | {
      readonly kind: 'user_message';
      readonly id: string;
      readonly turnId: string;
      readonly message: Message;
      readonly groupedWithPrevious?: boolean;
      readonly groupedWithNext?: boolean;
      readonly continuesSteer?: boolean;
    }
  | {
      readonly kind: 'assistant_text';
      readonly id: string;
      readonly turnId: string;
      readonly item: Item;
    }
  | {
      readonly kind: 'work_group';
      readonly id: string;
      readonly turnId: string;
      readonly items: readonly Item[];
      readonly status: ItemStatus;
    }
  | {
      readonly kind: 'delegation';
      readonly id: string;
      readonly turnId: string;
      readonly item: Item;
    }
  | {
      readonly kind: 'delegation_group';
      readonly id: string;
      readonly turnId: string;
      readonly items: readonly Item[];
    }
  | {
      readonly kind: 'compaction';
      readonly id: string;
      readonly turnId: string;
      readonly item: Item;
    }
  | {
      readonly kind: 'error';
      readonly id: string;
      readonly turnId: string;
      readonly item?: Item;
      readonly reason?: Reason;
    }
  | {
      readonly kind: 'interaction';
      readonly id: string;
      readonly turnId: string;
      readonly interaction: Interaction;
    };

export interface ISessionModel {
  readonly key: string;
  readonly loading: boolean;
  readonly error?: string;
  readonly cwd: string;
  readonly turns: readonly TurnContent[];
  readonly hasOlderTurns: boolean;
  readonly loadingOlder: boolean;
  readonly queue: Queue;
  readonly submissions: readonly Submission[];
  readonly queuedSubmissions: readonly Submission[];
  readonly activeTurnId?: string;
  readonly isRunning: boolean;
  readonly pendingInteractions: readonly Interaction[];
  readonly draftText: string;
  readonly quote?: string;
  readonly citations: readonly AssistantCitation[];
  readonly editingCitationId?: string;
  readonly messageCitations: Readonly<Record<string, readonly AssistantCitation[]>>;
  readonly messageDisplayText: Readonly<Record<string, string>>;
  readonly loadedChangeDiffs: Readonly<Record<string, string>>;
  readonly attachments: readonly Attachment[];
  readonly pendingUploads: readonly PendingFileUpload[];
  readonly references: readonly ConversationReference[];
  readonly pastedResourceIds: readonly string[];
  readonly pastedTextByResourceId: Readonly<Record<string, string>>;
  readonly editingSubmissionId?: string;
  readonly isSending: boolean;
  readonly findOpen: boolean;
  readonly findQuery: string;
  readonly findMatches: readonly TimelineFindMatch[];
  readonly findMatchIds: readonly string[];
  readonly activeFindIndex: number;
  readonly findFocusRequestId: number;
  readonly timelineEntries: readonly TimelineEntry[];
  readonly turnNavigation: readonly TurnNavigationEntry[];
  readonly canSend: boolean;
}

/** Manages keyed live conversation sessions, timeline entries, drafts, queue commands, and interactions. */
export interface ISessionBaseService extends BrandedService {
  open(key: string, source: SessionSource): Promise<void>;
  destroy(key: string): void;
  session(key: string): ISessionModel | undefined;
  loadOlder(key: string): Promise<void>;
  readTurnNavigation(
    key: string,
    query?: TurnNavigationQuery,
  ): Promise<readonly TurnNavigationEntry[]>;
  setDraftText(key: string, text: string): void;
  setQuote(key: string, quote?: string): void;
  addCitation(key: string, citation: AssistantCitation, openEditor?: boolean): void;
  updateCitationComment(key: string, citationId: string, comment: string): void;
  removeCitation(key: string, citationId: string): void;
  setEditingCitationId(key: string, citationId?: string): void;
  addFile(key: string, file: File): Promise<Attachment | undefined>;
  retryUpload(key: string, pendingId: string): Promise<Attachment | undefined>;
  dismissUpload(key: string, pendingId: string): void;
  addPastedText(key: string, text: string): Promise<Attachment | undefined>;
  /** Removes an uploaded attachment by resource ID, or dismisses a pending upload by its ID. */
  removeAttachment(key: string, id: string): void;
  addReference(
    key: string,
    reference: Omit<ConversationReference, 'offset'> & { readonly offset?: number },
  ): void;
  findItemEventSeq(key: string, itemId: string): number | undefined;
  cacheChangeDiff(key: string, itemId: string, changeIndex: number, diff: string): void;
  /** Daemon URL of a file in its store, such as a generated image. */
  fileUrl(fileId: string): string;
  /**
   * Download URL of an attachment, undefined until the cloud signs it. The first read starts the
   * signing; observers re-render when the URL arrives.
   */
  attachmentUrl(resourceId: string): string | undefined;
  send(key: string, overrides?: Partial<SubmitInput>): Promise<void>;
  steer(key: string): Promise<void>;
  interrupt(key: string): Promise<void>;
  answer(key: string, interactionId: string, answer: Answer): Promise<void>;
  updateQueue(key: string, action: QueueAction): Promise<void>;
  startEditSubmission(key: string, submissionId: string): void;
  cancelEditSubmission(key: string): void;
  setFindOpen(key: string, open: boolean): void;
  setFindQuery(key: string, query: string): void;
  stepFind(key: string, delta: 1 | -1): void;
  listWorkspaceDirectory(key: string, path: string): Promise<readonly WorkspaceEntry[]>;
  listSkills(key: string): Promise<readonly SessionSkillSuggestion[]>;
  runSlashCommand(key: string, command: string): Promise<boolean>;
}

export const ISessionBaseService = createServiceId<ISessionBaseService>()('sessionBaseService');
