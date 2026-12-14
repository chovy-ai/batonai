import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  ConversationReference,
  FileRef,
  PathRef,
  Provider,
  Settings,
  SubmitItem,
} from '../../agent-conversation-data/contract/agent-conversation-data.interface';

export interface PendingSubmissionDraft {
  readonly requestId: string;
  readonly item: SubmitItem;
  readonly submitOnly: boolean;
}

interface PendingQueueReplacement {
  readonly revision: number;
  readonly item: SubmitItem;
}

export interface ComposerDraft {
  readonly text: string;
  readonly quote?: string;
  readonly files: readonly FileRef[];
  readonly paths: readonly PathRef[];
  readonly references?: readonly ConversationReference[];
  readonly mentions?: SubmitItem['mentions'];
  readonly pastedFileIds?: readonly string[];
  readonly dirty: Readonly<Pick<Partial<Settings>, 'model' | 'reasoningEffort' | 'serviceTier'>>;
  /** A queue edit retains the prior draft so cancelling, saving and reopening never consume it. */
  readonly queueEdit?: {
    readonly submissionId: string;
    readonly revision: number;
    readonly original: Omit<ComposerDraft, 'queueEdit'>;
    readonly originalSettings: Settings;
    readonly saved?: boolean;
    readonly permissionMode?: SubmitItem['permissionMode'];
    readonly item?: SubmitItem;
    readonly pendingSave?: PendingQueueReplacement;
  };
}

export interface NewConversationDraft {
  readonly provider: Provider;
  readonly cwd: string;
  readonly awaitingProvider?: boolean;
}

export interface FirstSubmissionDraft {
  readonly creation: {
    readonly provider: Provider;
    readonly cwd: string;
    readonly settings: Settings;
    readonly clientRequestId: string;
  };
  readonly submission: {
    readonly content: SubmitItem;
    readonly sentSettings: ComposerDraft['dirty'];
    readonly quote?: string;
  };
  readonly conversationId?: string;
}

export interface ConversationDraftRecord {
  readonly editor?: ComposerDraft;
  readonly pending: readonly PendingSubmissionDraft[];
  readonly newConversation?: NewConversationDraft;
  readonly first?: FirstSubmissionDraft;
  readonly sideActivation?: FirstSubmissionDraft['creation'];
}

/**
 * Stores per-conversation input in the renderer profile. Each mutation replaces one record
 * synchronously, including moving editor content to the outbox before a send. Storage failures
 * reach the caller so a failed write cannot silently consume input.
 */
export interface IConversationDraftDataService extends BrandedService {
  read(key: string): ConversationDraftRecord;
  readOutbox(key: string): readonly PendingSubmissionDraft[];
  writeOutbox(
    key: string,
    entries: readonly PendingSubmissionDraft[],
    consumeEditor?: boolean,
  ): void;
  saveEditor(key: string, editor: ComposerDraft): void;
  stage(key: string, submission: PendingSubmissionDraft, consumeEditor: boolean): void;
  acknowledge(key: string, requestId: string): void;
  saveNewConversation(key: string, draft: NewConversationDraft): void;
  saveFirstSubmission(
    key: string,
    first: FirstSubmissionDraft | undefined,
    consumeEditor?: boolean,
  ): void;
  restoreRejectedFirst(key: string, editor: ComposerDraft): void;
  saveSideActivation(key: string, activation?: FirstSubmissionDraft['creation']): void;
  remove(key: string): void;
}
export const IConversationDraftDataService = createServiceId<IConversationDraftDataService>()(
  'conversationDraftDataService',
);
