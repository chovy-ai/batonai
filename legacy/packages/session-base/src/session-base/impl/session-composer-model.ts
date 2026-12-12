import type { PathRef, SubmitItem } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { SessionError } from '../session-base.interface';
import type {
  ISessionComposerModel,
  SessionComposerAttachment,
  SessionComposerDraft,
} from '../session-composer.interface';
export class SessionComposerModel implements ISessionComposerModel {
  text = '';
  quote: string | undefined = undefined;
  mentions: SubmitItem['mentions'] = undefined;
  attachments = new Map<string, SessionComposerAttachment>();
  paths = new Map<string, PathRef>();
  draftError: SessionError | undefined = undefined;
  queueEdit: SessionComposerDraft['queueEdit'] = undefined;
  savingQueueEdit = false;
  constructor() {
    makeAutoObservable(this, {
      mentions: observable.ref,
      attachments: observable.shallow,
      paths: observable.shallow,
      draftError: observable.ref,
      queueEdit: observable.ref,
    });
  }
  get attachmentList(): readonly SessionComposerAttachment[] {
    return [...this.attachments.values()];
  }
  get pathEntries(): readonly (readonly [string, PathRef])[] {
    return [...this.paths];
  }
}
