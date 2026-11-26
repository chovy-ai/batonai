import type { Message } from '@batonai/data-service';
import type { IMessageModel } from '@batonai/feature-agent-conversation';
import { makeAutoObservable, observable } from 'mobx';

export class TaskMessageModel implements IMessageModel {
  constructor(public message: Message) {
    makeAutoObservable(this, { message: observable.ref });
  }
}
