import type { PathRef, Settings } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { ConversationError } from '../../agent-conversation/agent-conversation.interface';
import type { ComposerAttachment, IComposerModel } from '../composer.interface';

export class ComposerModel implements IComposerModel {
  text = '';
  attachments = new Map<string, ComposerAttachment>();
  paths = new Map<string, PathRef>();
  dirty: Partial<Settings> = {};
  settingsError?: ConversationError;

  constructor(public settings: Settings) {
    makeAutoObservable(this, {
      attachments: observable.shallow,
      paths: observable.shallow,
      settings: observable.ref,
      dirty: observable.ref,
      settingsError: observable.ref,
    });
  }
}
