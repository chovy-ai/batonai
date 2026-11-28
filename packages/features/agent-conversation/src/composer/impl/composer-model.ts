import type {
  ComposerDraft,
  ConversationReference,
  PathRef,
  Settings,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { ConversationError } from '../../agent-conversation/agent-conversation.interface';
import type { ComposerAttachment, IComposerModel } from '../composer.interface';

export class ComposerModel implements IComposerModel {
  text = '';
  references: readonly ConversationReference[] = [];
  quote: string | undefined = undefined;
  attachments = new Map<string, ComposerAttachment>();
  paths = new Map<string, PathRef>();
  dirty: Partial<Settings> = {};
  settingsError?: ConversationError;
  draftError?: ConversationError;
  savingPermission = false;
  queueEdit: ComposerDraft['queueEdit'] = undefined;
  savingQueueEdit = false;

  constructor(public settings: Settings) {
    makeAutoObservable(this, {
      attachments: observable.shallow,
      references: observable.ref,
      paths: observable.shallow,
      settings: observable.ref,
      dirty: observable.ref,
      settingsError: observable.ref,
      draftError: observable.ref,
      queueEdit: observable.ref,
    });
  }

  get attachmentList(): readonly ComposerAttachment[] {
    return [...this.attachments.values()];
  }

  get pathEntries(): readonly (readonly [string, PathRef])[] {
    return [...this.paths];
  }
}
