import { makeAutoObservable } from 'mobx';
import type { DaemonStreamStatus, IDaemonStreamModel } from '../daemon-stream.interface';

export class DaemonStreamModel implements IDaemonStreamModel {
  status: DaemonStreamStatus = 'connecting';

  get connected(): boolean {
    return this.status === 'connected';
  }

  constructor() {
    makeAutoObservable(this);
  }
}
