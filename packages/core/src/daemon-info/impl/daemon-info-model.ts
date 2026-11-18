import { makeAutoObservable } from 'mobx';
import type { DaemonInfo } from '../../daemon-client/daemon-client.interface';
import type { IDaemonInfoModel } from '../daemon-info.interface';

export class DaemonInfoModel implements IDaemonInfoModel {
  info: DaemonInfo | undefined = undefined;
  error: string | undefined = undefined;

  constructor() {
    makeAutoObservable(this);
  }
}
