import type { Interaction } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { ConversationError, IInteractionModel } from '../agent-conversation.interface';

export class InteractionModel implements IInteractionModel {
  answering = false;
  error?: ConversationError;

  constructor(public interaction: Interaction) {
    makeAutoObservable(this, { interaction: observable.ref, error: observable.ref });
  }
}
