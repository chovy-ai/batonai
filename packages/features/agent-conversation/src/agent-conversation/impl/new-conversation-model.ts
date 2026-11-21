import type { Provider } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { ConversationError, INewConversationModel } from '../agent-conversation.interface';

export class NewConversationModel implements INewConversationModel {
  cwd = '';
  creating = false;
  error?: ConversationError;

  constructor(
    readonly key: string,
    readonly provider: Provider,
  ) {
    makeAutoObservable(this, { key: false, provider: false, error: observable.ref });
  }
}
