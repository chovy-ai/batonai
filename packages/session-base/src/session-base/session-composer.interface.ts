import type { SessionComposerDraft } from '@batonai/data-service';

export type { SessionComposerDraft } from '@batonai/data-service';

import type { FileRef, PathRef, SubmitItem } from '@batonai/data-service';
import type { SessionError } from './session-base.interface';

export interface SessionComposerAttachment {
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
  readonly error?: SessionError;
}
export interface SessionComposerStore {
  read(key: string): SessionComposerDraft | undefined;
  save(key: string, draft: SessionComposerDraft): void;
  remove(key: string): void;
}
export interface SessionComposerOptions {
  readonly store?: SessionComposerStore;
  extend?(item: SubmitItem, quote?: string): SubmitItem;
  canSend?(): boolean;
  canSteer?(): boolean;
  queueEditSettings?(): Pick<SubmitItem, 'model' | 'reasoningEffort' | 'serviceTier'>;
  restore?(item: SubmitItem): void;
  textChanged?(previous: string, next: string): void;
  captureExtra?(): unknown;
  restoreExtra?(extra: unknown): void;
  cleared?(): void;
}
export interface ISessionComposerModel {
  readonly text: string;
  readonly quote?: string;
  readonly mentions?: SubmitItem['mentions'];
  readonly attachments: ReadonlyMap<string, SessionComposerAttachment>;
  readonly paths: ReadonlyMap<string, PathRef>;
  readonly attachmentList: readonly SessionComposerAttachment[];
  readonly pathEntries: readonly (readonly [string, PathRef])[];
  readonly draftError?: SessionError;
  readonly queueEdit?: SessionComposerDraft['queueEdit'];
  readonly savingQueueEdit: boolean;
}

export interface SessionComposerAvailability {
  readonly turnId?: string;
  readonly stopping: boolean;
  readonly sending: boolean;
  readonly canSend: boolean;
  readonly canSteer: boolean;
  readonly canStop: boolean;
  readonly canSave: boolean;
  readonly canEditLatest: boolean;
  readonly queueEditIssue?: 'gone' | 'changed';
}
