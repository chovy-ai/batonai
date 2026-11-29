import type { Interaction } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IInteractionModel, SessionError } from '../session-base.interface';

export class InteractionModel implements IInteractionModel {
  answering = false;
  error?: SessionError;

  constructor(public interaction: Interaction) {
    makeAutoObservable(this, { interaction: observable.ref, error: observable.ref });
  }
}
