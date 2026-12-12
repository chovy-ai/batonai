import type { Item } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IItemModel, SessionFeedback } from '../session-base.interface';

export class ItemModel implements IItemModel {
  kind: Item['kind'];
  status: Item['status'];
  parentItemId?: string;
  firstSeq: number;
  text: string;
  output: string;
  data: IItemModel['data'];
  lastSeq: number;

  constructor(
    item: Item,
    firstSeq: number,
    lastSeq: number,
    readonly feedback?: SessionFeedback,
  ) {
    const { itemId: _id, kind, status, parentItemId, text, output, ...data } = item;
    this.kind = kind;
    this.status = status;
    this.parentItemId = parentItemId;
    this.firstSeq = firstSeq;
    this.text = text ?? '';
    this.output = output ?? '';
    this.data = data;
    this.lastSeq = lastSeq;
    makeAutoObservable(this, {
      feedback: false,
      firstSeq: false,
      lastSeq: false,
      data: observable.ref,
    });
  }

  get errorMessage(): string | undefined {
    return this.data.error && this.feedback?.toolError(this.data.error.code);
  }
}
