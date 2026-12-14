import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  Attachment,
  ConversationReference,
  SubmitInput,
  WorkspaceEntry,
} from '@batonai/data-service';
import type { AssistantCitation } from '@batonai/ui/components';

/** The part of a composer that survives a restart: what the user typed and attached. */
export interface ComposerDraftState {
  readonly text: string;
  readonly attachments: readonly Attachment[];
  readonly pastedResourceIds: readonly string[];
  readonly quote?: string;
  readonly citations?: readonly AssistantCitation[];
  readonly references?: readonly ConversationReference[];
}

export interface ComposerSkillSuggestion {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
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

/**
 * What a composer sends: the input as the agent receives it, plus the citations and raw text the
 * timeline shows in place of the formatted prompt.
 */
export interface ComposerSubmission {
  readonly input: SubmitInput;
  readonly citations: readonly AssistantCitation[];
  readonly displayText: string;
}

/**
 * Where a composer sends to and keeps its draft. A live session supplies one through
 * ISessionBaseService.open; a page without a session (a new conversation) supplies its own.
 * A rejected send keeps the draft.
 */
export interface ComposerTarget {
  send(submission: ComposerSubmission): Promise<void>;
  /** Adds the input to the running turn; absent when the target never runs turns. */
  steer?(submission: ComposerSubmission): Promise<void>;
  /** Replaces a queued submission being edited; absent when the target has no queue. */
  replaceQueued?(submissionId: string, input: SubmitInput): Promise<void>;
  readDraft?(): ComposerDraftState | undefined;
  saveDraft?(draft: ComposerDraftState): void;
  clearDraft?(): void;
  listWorkspaceDirectory?(path: string, signal?: AbortSignal): Promise<readonly WorkspaceEntry[]>;
  listSkills?(signal?: AbortSignal): Promise<readonly ComposerSkillSuggestion[]>;
  runSlashCommand?(command: string): Promise<boolean>;
}

export interface IComposerModel {
  readonly key: string;
  readonly draftText: string;
  readonly quote?: string;
  readonly citations: readonly AssistantCitation[];
  readonly editingCitationId?: string;
  readonly attachments: readonly Attachment[];
  readonly pendingUploads: readonly PendingFileUpload[];
  readonly references: readonly ConversationReference[];
  readonly pastedResourceIds: readonly string[];
  readonly pastedTextByResourceId: Readonly<Record<string, string>>;
  /** The queued submission loaded for editing; sending replaces it instead of submitting. */
  readonly editingSubmissionId?: string;
  readonly isSending: boolean;
  readonly canSend: boolean;
}

/**
 * Manages keyed message composers: draft text, quotes, citations, references, attachment uploads
 * to the cloud, slash commands, and sending, steering or editing a queued submission through the
 * composer's target. Uploads report progress and failures on the model; a failed send keeps the
 * draft. Drafts are saved through the target after each change, except while editing a queued
 * submission.
 */
export interface ISessionComposerService extends BrandedService {
  /** Opens a composer, replacing any composer with the same key, and restores its saved draft. */
  open(key: string, target: ComposerTarget): void;
  destroy(key: string): void;
  composer(key: string): IComposerModel | undefined;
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
  send(key: string): Promise<void>;
  /** Steers the running turn; sends instead when the target cannot steer. */
  steer(key: string): Promise<void>;
  /** Loads a queued submission for editing, keeping the current draft to restore afterwards. */
  startEdit(key: string, submissionId: string, input: SubmitInput): void;
  cancelEdit(key: string): void;
  listWorkspaceDirectory(key: string, path: string): Promise<readonly WorkspaceEntry[]>;
  listSkills(key: string): Promise<readonly ComposerSkillSuggestion[]>;
  runSlashCommand(key: string, command: string): Promise<boolean>;
}

export const ISessionComposerService =
  createServiceId<ISessionComposerService>()('sessionComposerService');
