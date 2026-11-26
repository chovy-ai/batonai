import type { Item } from '@batonai/data-service';
import type { IItemModel } from '@batonai/feature-agent-conversation';
import { makeAutoObservable, observable } from 'mobx';
import { taskToolErrorMessage } from '../../common/task-board-error';

export class TaskItemModel implements IItemModel {
  kind: Item['kind'];
  status: Item['status'];
  parentItemId?: string;
  firstSeq: number;
  text: string;
  output: string;
  data: IItemModel['data'];
  lastSeq: number;

  constructor(item: Item, firstSeq: number, lastSeq: number) {
    const { itemId: _id, kind, status, parentItemId, text, output, ...data } = item;
    this.kind = kind;
    this.status = status;
    this.parentItemId = parentItemId;
    this.firstSeq = firstSeq;
    this.text = text ?? '';
    this.output = output ?? '';
    this.data = data;
    this.lastSeq = lastSeq;
    makeAutoObservable(this, { firstSeq: false, lastSeq: false, data: observable.ref });
  }

  get errorMessage(): string | undefined {
    return this.data.error && taskToolErrorMessage(this.data.error.code);
  }
}
