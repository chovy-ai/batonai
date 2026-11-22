import { makeAutoObservable, observable } from 'mobx';
import type { AgentEditValues, AgentError, IAgentEditModel, LoadStatus } from '../agent.interface';
import { AutosaveModel } from './autosave-model';
import { EditDraftModel } from './edit-draft-model';

export class AgentEditModel implements IAgentEditModel {
  status: LoadStatus = 'loading';
  error: AgentError | undefined = undefined;
  readonly autosave = new AutosaveModel();
  readonly instructions = new EditDraftModel<AgentEditValues['instructions']>();
  readonly customEnv = new EditDraftModel<AgentEditValues['customEnv']>();
  readonly customArgs = new EditDraftModel<AgentEditValues['customArgs']>();
  readonly mcpServer = new EditDraftModel<AgentEditValues['mcpServer']>();

  constructor() {
    makeAutoObservable(this, {
      error: observable.ref,
      autosave: false,
      instructions: false,
      customEnv: false,
      customArgs: false,
      mcpServer: false,
    });
  }
}
