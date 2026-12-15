import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  Answer,
  Attachment,
  ConversationEvent,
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
import type { AssistantCitation, ParsedTodoItem } from '@batonai/ui/components';
import type { ComposerDraftState, ComposerSkillSuggestion } from '../../composer';

export type { DelegationStatus, DelegationTask };

export interface SessionSnapshot {
  readonly turns: readonly TurnContent[];
  readonly hasOlderTurns: boolean;
  readonly queue: Queue;
  readonly submissions: readonly Submission[];
  readonly lastSeq: number;
  readonly cwd?: string;
}

export interface TimelineFindMatch {
  readonly entryId: string;
  readonly occurrence: number;
}

/**
 * One session's data, forwarded to data services with the session's ID. The draft and slash
 * command members feed the session's composer.
 */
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
  listSkills?(signal?: AbortSignal): Promise<readonly ComposerSkillSuggestion[]>;
  runSlashCommand?(command: string): Promise<boolean>;
  readDraft?(): ComposerDraftState | undefined;
  saveDraft?(draft: ComposerDraftState): void;
  clearDraft?(): void;
}

export interface ISessionItemModel extends Readonly<Item> {
  readonly firstAt: string;
  readonly updatedAt: string;
}

export interface ISessionTurnModel {
  readonly turnId: string;
  readonly turn: Turn;
  readonly messages: readonly Message[];
  readonly items: readonly ISessionItemModel[];
  readonly interactions: readonly Interaction[];
  readonly timelineEntries: readonly TimelineEntry[];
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
      readonly item: ISessionItemModel;
    }
  | {
      readonly kind: 'work_group';
      readonly id: string;
      readonly turnId: string;
      readonly items: readonly ISessionItemModel[];
      readonly status: ItemStatus;
    }
  | {
      readonly kind: 'delegation';
      readonly id: string;
      readonly turnId: string;
      readonly item: ISessionItemModel;
    }
  | {
      readonly kind: 'delegation_group';
      readonly id: string;
      readonly turnId: string;
      readonly items: readonly ISessionItemModel[];
    }
  | {
      readonly kind: 'compaction';
      readonly id: string;
      readonly turnId: string;
      readonly item: ISessionItemModel;
    }
  | {
      readonly kind: 'error';
      readonly id: string;
      readonly turnId: string;
      readonly item?: ISessionItemModel;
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
  readonly turns: readonly ISessionTurnModel[];
  readonly turnsById: ReadonlyMap<string, ISessionTurnModel>;
  readonly itemsById: ReadonlyMap<string, ISessionItemModel>;
  readonly hasOlderTurns: boolean;
  readonly loadingOlder: boolean;
  readonly queue: Queue;
  readonly submissions: readonly Submission[];
  readonly queuedSubmissions: readonly Submission[];
  readonly activeTurnId?: string;
  readonly isRunning: boolean;
  readonly pendingInteractions: readonly Interaction[];
  /** Citations and typed text of messages sent with citations, keyed by submission or message. */
  readonly messageCitations: Readonly<Record<string, readonly AssistantCitation[]>>;
  readonly messageDisplayText: Readonly<Record<string, string>>;
  readonly loadedChangeDiffs: Readonly<Record<string, string>>;
  readonly findOpen: boolean;
  readonly findQuery: string;
  readonly findMatches: readonly TimelineFindMatch[];
  readonly findMatchIds: readonly string[];
  readonly activeFindIndex: number;
  readonly findFocusRequestId: number;
  readonly timelineEntries: readonly TimelineEntry[];
  readonly latestTodos: readonly ParsedTodoItem[];
  readonly turnNavigation: readonly TurnNavigationEntry[];
}

/**
 * Manages keyed live sessions: snapshot, older turns, pushed events, timeline, queue commands,
 * interactions and find. Opening a session also opens its composer in IComposerService
 * under the same key, sending through the source; destroying the session closes the composer.
 */
export interface ISessionService extends BrandedService {
  open(key: string, source: SessionSource): Promise<void>;
  destroy(key: string): void;
  session(key: string): ISessionModel | undefined;
  loadOlder(key: string): Promise<void>;
  readTurnNavigation(
    key: string,
    query?: TurnNavigationQuery,
  ): Promise<readonly TurnNavigationEntry[]>;
  findItemEventSeq(key: string, itemId: string): number | undefined;
  cacheChangeDiff(key: string, itemId: string, changeIndex: number, diff: string): void;
  /** Daemon URL of a file in its store, such as a generated image. */
  fileUrl(fileId: string): string;
  /**
   * Download URL of an attachment, undefined until the cloud signs it. The first read starts the
   * signing; observers re-render when the URL arrives.
   */
  attachmentUrl(resourceId: string): string | undefined;
  interrupt(key: string): Promise<void>;
  answer(key: string, interactionId: string, answer: Answer): Promise<void>;
  updateQueue(key: string, action: QueueAction): Promise<void>;
  setFindOpen(key: string, open: boolean): void;
  setFindQuery(key: string, query: string): void;
  stepFind(key: string, delta: 1 | -1): void;
}

export const ISessionService = createServiceId<ISessionService>()('sessionService');
