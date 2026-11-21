import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { FileRef, PathRef, Settings, SubmitItem } from '@batonai/data-service';
import type { ConversationError } from '../agent-conversation/agent-conversation.interface';

export interface ComposerAttachment {
  readonly key: string;
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
  readonly status: 'uploading' | 'ready' | 'error';
  readonly progress: number;
  readonly file?: FileRef;
  readonly error?: ConversationError;
}

export interface IComposerModel {
  readonly text: string;
  readonly attachments: ReadonlyMap<string, ComposerAttachment>;
  readonly paths: ReadonlyMap<string, PathRef>;
  readonly settings: Settings;
  readonly dirty: Readonly<Partial<Settings>>;
  readonly settingsError?: ConversationError;
}

/** Owns the in-memory composer per conversation or draft, including cancellation of uploads. */
export interface IComposerService extends BrandedService {
  composer(idOrKey: string): IComposerModel;
  init(idOrKey: string, settings: Settings): void;
  setText(idOrKey: string, text: string): void;
  addFiles(idOrKey: string, files: readonly File[]): void;
  removeAttachment(idOrKey: string, key: string): void;
  setSettings(idOrKey: string, patch: Partial<Settings>, conversationId?: string): void;
  canSend(idOrKey: string): boolean;
  take(idOrKey: string): { content: SubmitItem; sentSettings: Partial<Settings> };
  restore(idOrKey: string, content: SubmitItem): void;
  receiveSettings(idOrKey: string, settings: Settings): void;
  move(fromKey: string, toConversationId: string): void;
  release(idOrKey: string): void;
}

export const IComposerService = createServiceId<IComposerService>()('composerService');
