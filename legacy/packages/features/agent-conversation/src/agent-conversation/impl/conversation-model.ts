import type { ConversationSummary } from '@batonai/data-service';
import type { ISessionModel } from '@batonai/session-base';
import { makeAutoObservable, observable } from 'mobx';
import { defaultSettings } from '../../common/settings';
import type { IConversationModel } from '../agent-conversation.interface';
export class ConversationModel implements IConversationModel {
  summary?: ConversationSummary;
  settings = defaultSettings;
  constructor(readonly session: ISessionModel) {
    makeAutoObservable(this, {
      session: false,
      summary: observable.ref,
      settings: observable.ref,
    });
  }
}
