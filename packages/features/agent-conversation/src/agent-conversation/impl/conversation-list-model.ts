import type { ConversationSummary } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { ConversationError, IConversationListModel } from '../agent-conversation.interface';

export class ConversationListModel implements IConversationListModel {
  summaries = new Map<string, ConversationSummary>();
  deleted = new Map<string, number>();
  listSeq = 0;
  status: IConversationListModel['status'] = 'loading';
  error?: ConversationError;

  constructor() {
    makeAutoObservable(this, {
      summaries: observable.shallow,
      deleted: observable.shallow,
      error: observable.ref,
    });
  }

  get ids(): string[] {
    return [...this.summaries.values()]
      .sort((a, b) => Number(a.archived) - Number(b.archived) || b.listSeq - a.listSeq)
      .map(({ conversationId }) => conversationId);
  }
}
