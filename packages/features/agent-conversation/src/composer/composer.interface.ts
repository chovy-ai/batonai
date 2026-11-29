import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  ComposerDraft,
  ConversationReference,
  FileRef,
  FirstSubmissionDraft,
  PathRef,
  Provider,
  Settings,
  SubmitItem,
} from '@batonai/data-service';
import type { ConversationError } from '../agent-conversation/agent-conversation.interface';

export interface ComposerAttachment {
  readonly key: string;
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
  readonly status: 'uploading' | 'ready' | 'error';
  readonly progress: number;
  readonly file?: FileRef;
  readonly foldedPaste?: boolean;
  readonly pastedText?: string;
  readonly previewText?: string;
  readonly charCount?: number;
  readonly previewUrl?: string;
  readonly duration?: string;
  readonly error?: ConversationError;
}

export interface IComposerModel {
  readonly text: string;
  readonly references: readonly ConversationReference[];
  readonly quote?: string;
  readonly attachments: ReadonlyMap<string, ComposerAttachment>;
  readonly paths: ReadonlyMap<string, PathRef>;
  readonly attachmentList: readonly ComposerAttachment[];
  readonly pathEntries: readonly (readonly [string, PathRef])[];
  readonly settings: Settings;
  readonly dirty: Readonly<Partial<Settings>>;
  readonly settingsError?: ConversationError;
  readonly draftError?: ConversationError;
  readonly savingPermission: boolean;
  readonly queueEdit?: ComposerDraft['queueEdit'];
  readonly savingQueueEdit: boolean;
}

export type ComposerSubmission = FirstSubmissionDraft['submission'];

/** Owns each composer, its saved input and the lifetime of local uploads. */
export interface IComposerService extends BrandedService {
  composer(idOrKey: string): IComposerModel;
  init(idOrKey: string, settings: Settings): void;
  setText(idOrKey: string, text: string): void;
  foldPastedText(idOrKey: string, text: string): boolean;
  restorePastedText(idOrKey: string, key: string): Promise<boolean>;
  insertReference(idOrKey: string, text: string, reference: ConversationReference): void;
  setQuote(idOrKey: string, quote?: string): void;
  addFiles(idOrKey: string, files: readonly File[]): void;
  removeAttachment(idOrKey: string, key: string): void;
  setSettings(idOrKey: string, patch: Partial<Settings>): void;
  reportSettingsError(idOrKey: string, error: unknown): void;
  savePermission(
    idOrKey: string,
    provider: Provider,
    mode: Settings['permissionMode'],
    draft: boolean,
  ): Promise<boolean>;
  canSend(idOrKey: string): boolean;
  beginQueueEdit(id: string, submissionId: string, revision: number, item: SubmitItem): boolean;
  prepareQueueEdit(
    id: string,
  ): { submissionId: string; revision: number; item: SubmitItem } | undefined;
  finishQueueEdit(id: string, saved: boolean): void;
  cancelQueueEdit(id: string): boolean;
  take(idOrKey: string): ComposerSubmission;
  stage(
    id: string,
    requestId: string,
    submitOnly: boolean,
    accept?: (item: SubmitItem) => void,
  ): SubmitItem | undefined;
  stageFirst(
    id: string,
    creation: FirstSubmissionDraft['creation'],
  ): FirstSubmissionDraft | undefined;
  restoreRejectedFirst(id: string, first: FirstSubmissionDraft): void;
  restore(idOrKey: string, content: SubmitItem, quote?: string): void;
  receiveSettings(idOrKey: string, settings: Settings): void;
  move(fromKey: string, toConversationId: string): void;
  release(idOrKey: string): void;
  discard(idOrKey: string): void;
}

export const IComposerService = createServiceId<IComposerService>()('composerService');
