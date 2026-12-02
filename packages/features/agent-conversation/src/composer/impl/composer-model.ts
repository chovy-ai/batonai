import type { ConversationReference, Settings } from '@batonai/data-service';
import type { ISessionComposerModel } from '@batonai/session-base';
import { makeAutoObservable, observable } from 'mobx';
import type { ConversationError } from '../../agent-conversation/agent-conversation.interface';
import type { IComposerModel } from '../composer.interface';
export class ComposerModel implements IComposerModel {
  references: readonly ConversationReference[] = [];
  dirty: Partial<Settings> = {};
  settingsError: ConversationError | undefined = undefined;
  savingPermission = false;
  core!: ISessionComposerModel;
  constructor(public settings: Settings) {
    makeAutoObservable(this, {
      core: false,
      references: observable.ref,
      settings: observable.ref,
      dirty: observable.ref,
      settingsError: observable.ref,
    });
  }
  get text() {
    return this.core.text;
  }
  get quote() {
    return this.core.quote;
  }
  get attachments() {
    return this.core.attachments;
  }
  get paths() {
    return this.core.paths;
  }
  get attachmentList() {
    return this.core.attachmentList;
  }
  get pathEntries() {
    return this.core.pathEntries;
  }
  get draftError() {
    return this.core.draftError;
  }
  get queueEdit() {
    return this.core.queueEdit;
  }
  get savingQueueEdit() {
    return this.core.savingQueueEdit;
  }
}
