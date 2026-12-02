import type { Interaction } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IInteractionModel, QuestionDraft, SessionError } from '../session-base.interface';

export class InteractionModel implements IInteractionModel {
  answering = false;
  closed = false;
  error?: SessionError;
  questionIndex = 0;
  questionDraft = new Map<string, QuestionDraft>();

  constructor(public interaction: Interaction) {
    makeAutoObservable(this, {
      interaction: observable.ref,
      error: observable.ref,
      questionDraft: observable.shallow,
    });
  }

  get canRespond(): boolean {
    const { status, detached, request } = this.interaction;
    return (
      status === 'pending' &&
      !this.closed &&
      !(detached && 'questions' in request && request.questions.some((question) => question.secret))
    );
  }
}
