import type { Message } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IMessageModel } from '../agent-conversation.interface';

export class MessageModel implements IMessageModel {
  constructor(readonly message: Message) {
    makeAutoObservable(this, { message: observable.ref });
  }
}
