import type { AgentDraft } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { AgentError, AgentInputErrors, IAgentDraftModel } from '../agent.interface';

export class AgentDraftModel implements IAgentDraftModel {
  draft: AgentDraft;
  creating = false;
  uploadingAvatar = false;
  errors: AgentInputErrors = {};
  error: AgentError | undefined = undefined;
  createdAgentId: string | undefined = undefined;
  skillError: AgentError | undefined = undefined;

  constructor(
    readonly key: string,
    draft: AgentDraft,
    readonly initialAvatar?: string,
  ) {
    this.draft = draft;
    makeAutoObservable(this, {
      key: false,
      initialAvatar: false,
      draft: observable.ref,
      errors: observable.ref,
      error: observable.ref,
      skillError: observable.ref,
    });
  }

  get step(): 1 | 2 | 3 {
    return this.createdAgentId ? 3 : this.draft.step;
  }

  get dirty(): boolean {
    if (this.createdAgentId) {
      return false;
    }
    const { avatar, ...input } = this.draft.input;
    return (
      this.draft.provider !== undefined ||
      this.draft.skillIds.length > 0 ||
      (avatar !== undefined && avatar !== this.initialAvatar) ||
      Object.values(input).some((value) => value !== undefined && value !== '')
    );
  }
}
