import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  ConversationReference,
  FirstSubmissionDraft,
  Provider,
  Settings,
  SubmitItem,
} from '@batonai/data-service';
import type { ISessionComposerModel, SessionComposerAttachment } from '@batonai/session-base';
import type { ConversationError } from '../agent-conversation/agent-conversation.interface';

export type ComposerAttachment = SessionComposerAttachment;
export interface IComposerModel extends ISessionComposerModel {
  readonly references: readonly ConversationReference[];
  readonly quote?: string;
  readonly settings: Settings;
  readonly dirty: Readonly<Partial<Settings>>;
  readonly settingsError?: ConversationError;
  readonly savingPermission: boolean;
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
  retryAttachment(idOrKey: string, key: string): void;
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
