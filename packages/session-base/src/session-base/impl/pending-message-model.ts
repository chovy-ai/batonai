import type { SubmitItem } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IPendingMessageModel, SessionError } from '../session-base.interface';

export class PendingMessageModel implements IPendingMessageModel {
  status: IPendingMessageModel['status'] = 'sending';
  error?: SessionError;
  submissionId?: string;
  messageId?: string;

  constructor(
    readonly key: string,
    readonly content: SubmitItem,
    public submitOnly: boolean,
  ) {
    makeAutoObservable(this, { key: false, content: false, error: observable.ref });
  }
}
