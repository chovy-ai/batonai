import type { DaemonInfo } from '@batonai/data-service';
import type { DaemonStreamStatus } from '@batonai/infra';
import { makeAutoObservable } from 'mobx';
import type { IDaemonStatusModel } from '../daemon-status.interface';

export class DaemonStatusModel implements IDaemonStatusModel {
  status: DaemonStreamStatus = 'connecting';
  info: DaemonInfo | undefined = undefined;
  error: IDaemonStatusModel['error'] = undefined;

  constructor() {
    makeAutoObservable(this);
  }
}
