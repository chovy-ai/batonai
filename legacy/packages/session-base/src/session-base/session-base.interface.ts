import type {
  ISessionComposerModel,
  SessionComposerAvailability,
  SessionComposerDraft,
  SessionComposerOptions,
} from './session-composer.interface';

export { type SessionDraftPreview, sessionDraftPreview } from '../common/session-draft-preview';
export type {
  ISessionComposerModel,
  SessionComposerAttachment,
  SessionComposerAvailability,
  SessionComposerDraft,
  SessionComposerOptions,
  SessionComposerStore,
} from './session-composer.interface';

import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type {
  Answer,
  CompletionPosition,
  ComposerPreferences,
  ConversationEvent,
  EventPage,
  IConversationPresentationDataService,
  Interaction,
  Item,
  ItemKind,
  ItemStatus,
  Message,
  PendingSubmissionDraft,
  Queue,
  QueueAction,
  Submission,
  SubmitItem,
  Turn,
  TurnContent,
  TurnNavigationEntry,
  TurnNavigationPage,
  TurnNavigationQuery,
  TurnPage,
} from '@batonai/data-service';
import type { IDaemonSubscription } from '@batonai/infra';
import type { ComponentType, DragEventHandler, ReactNode } from 'react';

export { type ProjectedItem, projectTurnRows, type TurnEntry } from '../common/project-turn-rows';
export { sentAttachmentKind } from '../common/sent-attachment-kind';
export type { CompletionPosition, ComposerPreferences, TurnNavigationQuery };
export type NavigationPage = Omit<TurnNavigationPage, 'turns'>;

export type NavigationResult = { readonly page: NavigationPage } | { readonly error: SessionError };

export interface SessionError {
  readonly code?: number;
  readonly message: string;
  readonly traceId?: string;
  readonly gone?: boolean;
}

export type SyncState =
  | { readonly status: 'loading' | 'live' | 'catching_up' }
  | { readonly status: 'error'; readonly error: SessionError };

export interface ISessionModel {
  readonly capabilities: SessionCapabilities;
  readonly loadingOlder: boolean;
  readonly seq: number;
  readonly turnIds: readonly string[];
  readonly orderedTurnIds: readonly string[];
  readonly recentTurnIds: readonly string[];
  readonly navigationEntries: ReadonlyMap<number, TurnNavigationEntry>;
  readonly turns: ReadonlyMap<string, ITurnModel>;
  readonly items: ReadonlyMap<string, IItemModel>;
  readonly messages: ReadonlyMap<string, IMessageModel>;
  readonly interactions: ReadonlyMap<string, IInteractionModel>;
  readonly submissions: ReadonlyMap<string, Submission>;
  readonly queue: Queue;
  readonly queueErrorMessage?: string;
  readonly hasOlderTurns: boolean;
  readonly sync: SyncState;
  readonly pending: ReadonlyMap<string, IPendingMessageModel>;
  readonly activeTurnId?: string;
  readonly stoppingTurnId?: string;
  readonly sending: boolean;
  readonly queueUpdating: boolean;
  readonly pendingApprovalIds: readonly string[];
  readonly pendingQuestionIds: readonly string[];
  readonly activeQuestionId?: string;
  readonly answering: boolean;
  readonly commandError?: SessionError;
  readonly olderError?: SessionError;
}

export type TurnRow =
  | { type: 'user_message'; id: string }
  | { type: 'assistant_text'; id: string; reasoningIds: string[] }
  | { type: 'tool_group'; ids: string[] }
  | { type: 'interaction'; id: string }
  | { type: 'compaction'; id: string }
  | { type: 'delegation'; id: string };

export interface ITurnModel {
  readonly turn: Turn;
  readonly itemIds: readonly string[];
  readonly messageIds: readonly string[];
  readonly interactionIds: readonly string[];
  readonly stopping: boolean;
  readonly stopError?: SessionError;
  readonly errorMessage?: string;
  readonly rows: readonly TurnRow[];
  readonly showProcessing: boolean;
  readonly finalItemId?: string;
  readonly workCollapsed: boolean;
}

export interface IItemModel {
  readonly kind: ItemKind;
  readonly status: ItemStatus;
  readonly parentItemId?: string;
  readonly firstSeq: number;
  readonly text: string;
  readonly output: string;
  readonly data: Omit<Item, 'itemId' | 'kind' | 'status' | 'parentItemId' | 'text' | 'output'>;
  readonly errorMessage?: string;
  readonly lastSeq: number;
}

export interface IMessageModel {
  readonly message: Message;
}

export interface IInteractionModel {
  readonly interaction: Interaction;
  readonly canRespond: boolean;
  readonly answering: boolean;
  readonly closed: boolean;
  readonly error?: SessionError;
  readonly questionIndex: number;
  readonly questionDraft: ReadonlyMap<string, QuestionDraft>;
}

export interface QuestionDraft {
  readonly selected: readonly string[];
  readonly custom: string;
}

export interface IPendingMessageModel {
  readonly key: string;
  readonly content: SubmitItem;
  readonly status: 'sending' | 'failed' | 'uncertain';
  readonly submitOnly: boolean;
  readonly error?: SessionError;
  readonly submissionId?: string;
  readonly messageId?: string;
}

export type ImageState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly url: string; readonly mimeType?: string }
  | { readonly status: 'error'; readonly error: SessionError };

export type WorkspaceResource<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly value: T }
  | { readonly status: 'error'; readonly error: SessionError };

export interface SessionCapabilities {
  readonly send: boolean;
  readonly steer: boolean;
  readonly interrupt: boolean;
  readonly queue: boolean;
  readonly navigation: boolean;
}
export interface SessionSnapshot {
  readonly turns: readonly TurnContent[];
  readonly hasOlderTurns: boolean;
  readonly lastSeq: number;
  readonly queue?: Queue;
  readonly submissions?: readonly Submission[];
}
export type SessionPush =
  | {
      readonly type?: string;
      readonly fromSeq?: number;
      readonly toSeq: number;
      readonly events?: readonly ConversationEvent[];
    }
  | { readonly type: 'invalid'; readonly error: Error };
export interface SessionFeedback {
  turnError(turn: Turn): string | undefined;
  toolError(code: number): string;
  queueError(code: number): string;
}
export interface ISessionSource<T extends SessionSnapshot = SessionSnapshot> {
  readonly feedback?: SessionFeedback;
  load(limit: number, signal?: AbortSignal): Promise<T>;
  listTurns(before: number, limit: number, signal?: AbortSignal): Promise<TurnPage>;
  listEvents(after: number, limit: number, signal?: AbortSignal): Promise<EventPage>;
  subscribe(receive: (push: SessionPush) => void): IDaemonSubscription;
  answerInteraction(id: string, answer: Answer): Promise<void>;
  describeError(error: unknown): SessionError;
  supportsSteer?(snapshot: T): boolean;
  readonly sending?: {
    isDefinitiveRejection?(error: unknown): boolean;
    submit(
      item: SubmitItem,
      requestId?: string,
    ): Promise<{ submission: Submission; queue: Queue; turn?: Turn }>;
    steer?(input: Pick<SubmitItem, 'text' | 'files' | 'paths'>): Promise<{ message: Message }>;
    readOutbox?(): readonly PendingSubmissionDraft[];
    writeOutbox?(entries: readonly PendingSubmissionDraft[], consumeEditor?: boolean): void;
  };
  readonly interrupting?: { interruptTurn(id: string): Promise<void> };
  readonly queue?: {
    getQueue(signal?: AbortSignal): Promise<{ queue: Queue; submissions: Submission[] }>;
    updateQueue(action: QueueAction, revision: number): Promise<Queue>;
  };
  readonly navigation?: {
    getTurnNavigation(
      query: TurnNavigationQuery,
      signal?: AbortSignal,
    ): Promise<TurnNavigationPage>;
  };
}
export interface SessionHandlers<T extends SessionSnapshot = SessionSnapshot> {
  snapshotApplied?(snapshot: T): void;
  eventsApplied?(events: readonly ConversationEvent[]): void;
  openResource?(href: string, kind?: 'path'): Promise<SessionError | undefined>;
  completionShown?(position: CompletionPosition): void;
  openAttachment?(fileId: string, name: string): void;
}
export interface SessionOpenOptions<T extends SessionSnapshot = SessionSnapshot> {
  readonly source: ISessionSource<T>;
  readonly handlers?: SessionHandlers<T>;
}
export interface SessionQueueItemProps {
  readonly readOnly?: boolean;
  readonly editing?: boolean;
  readonly locked?: boolean;
  readonly saving?: boolean;
  readonly sideEntries?: boolean;
  readonly onCancel?: () => void;
  readonly id: string;
  readonly sessionKey: string;
  readonly dropTarget: boolean;
  readonly onDragStart: DragEventHandler<HTMLButtonElement>;
  readonly onDragEnd: DragEventHandler<HTMLButtonElement>;
  readonly onDragOver: DragEventHandler<HTMLLIElement>;
  readonly onDrop: DragEventHandler<HTMLLIElement>;
  readonly onEdit: () => void;
  readonly onTransfer?: (submissionId: string, revision: number) => void;
}

export interface SessionSlotProps {
  readonly sessionKey: string;
  readonly onOpenConversation?: (id: string) => void;
  readonly onOpenDelegation?: (taskId: string) => void;
}
export interface SessionItemSlotProps extends SessionSlotProps {
  readonly itemId: string;
}
export interface SessionReferenceSlotProps extends SessionSlotProps {
  readonly messageId: string;
  readonly index: number;
}
export interface SessionTurnSlotProps extends SessionSlotProps {
  readonly turnId: string;
  readonly children?: ReactNode;
}
export interface SessionSlots {
  readonly composerControls?: ComponentType<SessionSlotProps>;
  readonly composerTray?: ComponentType<SessionSlotProps>;
  readonly interactionNote?: ComponentType<SessionItemSlotProps>;
  readonly history?: ComponentType<SessionSlotProps>;
  readonly delegation?: ComponentType<SessionItemSlotProps>;
  readonly reference?: ComponentType<SessionReferenceSlotProps>;
  readonly fileChanges?: ComponentType<SessionItemSlotProps>;
  readonly turnActions?: ComponentType<SessionTurnSlotProps>;
  readonly turnEnd?: ComponentType<SessionTurnSlotProps>;
  readonly queueItem?: ComponentType<SessionQueueItemProps>;
}
/** Owns independent source-backed sessions. open starts IO, holds suspend subscriptions, destroy releases retained state. Failures are described by the source and retained on the model. */
export interface ISessionBaseService extends BrandedService {
  readonly composerPreferences: ComposerPreferences;
  readonly composerPreferencesError?: SessionError;
  initComposerPreferences(
    data: Pick<
      IConversationPresentationDataService,
      'readComposerPreferences' | 'saveComposerPreferences'
    >,
  ): void;
  setComposerPreferences(preferences: ComposerPreferences): void;
  initComposer(key: string, options: SessionComposerOptions): IDisposable;
  composer(key: string): ISessionComposerModel;
  setComposerText(key: string, text: string): void;
  setComposerQuote(key: string, quote?: string): void;
  /** Loaded user prompts, newest first. Returns undefined while a question is pending. */
  getComposerPromptHistory(key: string): readonly string[] | undefined;
  setComposerMentions(key: string, mentions: SubmitItem['mentions']): void;
  addComposerFiles(key: string, files: readonly File[]): void;
  retryComposerAttachment(key: string, attachmentKey: string): void;
  removeComposerAttachment(key: string, attachmentKey: string): void;
  foldComposerPaste(key: string, text: string): boolean;
  restoreComposerPaste(key: string, attachmentKey: string): Promise<boolean>;
  canSendComposer(key: string): boolean;
  composerAvailability(key: string): SessionComposerAvailability;
  editLatestQueued(key: string): Promise<boolean>;
  stageComposer(key: string, accept?: (item: SubmitItem) => void): SubmitItem | undefined;
  restoreComposer(key: string, item: SubmitItem): void;
  captureComposer(key: string): SessionComposerDraft;
  applyComposer(key: string, draft: SessionComposerDraft): void;
  clearComposer(key: string): void;
  moveComposer(fromKey: string, toKey: string): void;
  releaseComposer(key: string): void;
  beginComposerQueueEdit(key: string, id: string, revision: number, item: SubmitItem): boolean;
  prepareComposerQueueEdit(
    key: string,
  ): { submissionId: string; revision: number; item: SubmitItem } | undefined;
  finishComposerQueueEdit(key: string, saved: boolean): void;
  cancelComposerQueueEdit(key: string): boolean;
  submitComposer(key: string, intent?: 'send' | 'steer'): void | Promise<void>;

  open<T extends SessionSnapshot>(key: string, options: SessionOpenOptions<T>): IDisposable;
  session(key: string): ISessionModel | undefined;
  destroy(key: string): void;
  ready(key: string, retry?: boolean): Promise<boolean>;
  refresh(key: string, authoritative?: boolean): void;
  loadOlder(key: string): Promise<void>;
  retry(key: string): void;
  readTurnNavigation(
    key: string,
    query: TurnNavigationQuery,
  ): Promise<NavigationResult | undefined>;
  send(
    key: string,
    item: SubmitItem,
    intent?: 'send' | 'steer',
    requestId?: string,
    consumeEditor?: boolean,
  ): boolean;
  resend(key: string, target: { pendingKey: string } | { turnId: string }): void;
  interrupt(key: string, turnId?: string): void;
  answer(key: string, id: string, answer: Answer): void;
  selectQuestion(key: string, id: string): void;
  setQuestionIndex(key: string, id: string, index: number): void;
  setQuestionDraft(key: string, id: string, questionId: string, draft: QuestionDraft): void;
  updateQueue(key: string, action: QueueAction, revision?: number): Promise<boolean>;
  resumeQueue(key: string): void;
  pauseQueue(key: string): void;
  sendQueuedNow(
    key: string,
    id: string,
    revision: number,
    expectedTurnId: string | undefined,
  ): void;
  removeQueued(key: string, id: string): void;
  moveQueued(key: string, id: string, target: string, revision: number): void;
  replaceQueued(key: string, id: string, item: SubmitItem, revision: number): Promise<boolean>;
  image(fileId: string): ImageState | undefined;
  holdImage(fileId: string): IDisposable;
  retryImage(fileId: string): void;
  attachment(fileId: string): WorkspaceResource<Blob> | undefined;
  holdAttachment(fileId: string): IDisposable;
  attachmentPreview(
    fileId: string,
  ): WorkspaceResource<{ readonly url: string; readonly text?: string }> | undefined;
  loadAttachment(fileId: string, reload?: boolean): void;
  /** Returns whether the session owner handled the preview. */
  openAttachment(key: string, fileId: string, name: string): boolean;
  canOpenResource(key: string): boolean;
  openResource(key: string, href: string, kind?: 'path'): Promise<SessionError | undefined>;
  completionShown(key: string, position: CompletionPosition): void;
  editQueued(key: string, id: string, revision: number): Promise<boolean>;
  slots(key: string): SessionSlots;
  registerSlots(key: string, slots: SessionSlots): IDisposable;
  clearError(key: string): void;
  reportError(key: string, error: unknown): void;
  submittedTurn(key: string, turnId: string): void;
}
export const ISessionBaseService = createServiceId<ISessionBaseService>()('sessionBaseService');
