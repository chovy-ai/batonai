import { makeAutoObservable } from 'mobx';
import type { ISessionBaseModel } from '../session-base.interface';

export class SessionBaseModel implements ISessionBaseModel {
  ready = false;

  constructor() {
    makeAutoObservable(this);
  }
}
