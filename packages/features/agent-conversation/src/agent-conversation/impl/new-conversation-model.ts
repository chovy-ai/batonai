import type { Provider } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { ConversationError, INewConversationModel } from '../agent-conversation.interface';

export class NewConversationModel implements INewConversationModel {
  provider: Provider;
  creating = false;
  uncertain = false;
  sidePending = false;
  conversationId?: string;
  firstText?: string;
  error?: ConversationError;

  constructor(
    readonly key: string,
    provider: Provider,
    public cwd: string,
  ) {
    this.provider = provider;
    makeAutoObservable(this, { key: false, error: observable.ref });
  }
}
