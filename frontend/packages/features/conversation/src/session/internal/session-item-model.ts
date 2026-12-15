import type { Item, ItemKind, ItemStatus } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { ISessionItemModel } from '../contract/session.interface';

export class SessionItemModel implements ISessionItemModel {
  readonly itemId: string;
  kind: ItemKind;
  status: ItemStatus;
  text?: string = undefined;
  output?: string = undefined;
  data: Item;
  firstAt: string;
  updatedAt: string;
  lastSeq: number;

  constructor(item: Item, firstAt: string, updatedAt: string, lastSeq: number) {
    this.itemId = item.itemId;
    this.kind = item.kind;
    this.status = item.status;
    this.text = item.text;
    this.output = item.output;
    this.data = item;
    this.firstAt = firstAt;
    this.updatedAt = updatedAt;
    this.lastSeq = lastSeq;
    makeAutoObservable(this, {
      data: observable.ref,
      lastSeq: false,
    });
  }

  get parentItemId(): Item['parentItemId'] {
    return this.data.parentItemId;
  }

  get command(): Item['command'] {
    return this.data.command;
  }

  get cwd(): Item['cwd'] {
    return this.data.cwd;
  }

  get exitCode(): Item['exitCode'] {
    return this.data.exitCode;
  }

  get durationMs(): Item['durationMs'] {
    return this.data.durationMs;
  }

  get elapsedMs(): Item['elapsedMs'] {
    return this.data.elapsedMs;
  }

  get changes(): Item['changes'] {
    return this.data.changes;
  }

  get changesIncomplete(): Item['changesIncomplete'] {
    return this.data.changesIncomplete;
  }

  get tool(): Item['tool'] {
    return this.data.tool;
  }

  get server(): Item['server'] {
    return this.data.server;
  }

  get input(): Item['input'] {
    return this.data.input;
  }

  get result(): Item['result'] {
    return this.data.result;
  }

  get mimeType(): Item['mimeType'] {
    return this.data.mimeType;
  }

  get fileId(): Item['fileId'] {
    return this.data.fileId;
  }

  get error(): Item['error'] {
    return this.data.error;
  }

  get sessionId(): Item['sessionId'] {
    return this.data.sessionId;
  }

  get owner(): Item['owner'] {
    return this.data.owner;
  }

  get provider(): Item['provider'] {
    return this.data.provider;
  }
}
