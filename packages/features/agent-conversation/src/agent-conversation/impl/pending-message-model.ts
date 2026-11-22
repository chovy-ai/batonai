import type { SubmitItem } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { ConversationError, IPendingMessageModel } from '../agent-conversation.interface';

export class PendingMessageModel implements IPendingMessageModel {
  status: IPendingMessageModel['status'] = 'sending';
  error?: ConversationError;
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
