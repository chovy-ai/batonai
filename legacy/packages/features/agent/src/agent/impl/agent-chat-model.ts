import type { AgentSession } from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IAgentChatListModel, IAgentNewChatModel } from '../agent.interface';
export class AgentChatListModel implements IAgentChatListModel {
  sessions = new Map<string, AgentSession>();
  status: IAgentChatListModel['status'] = 'idle';
  error: string | undefined = undefined;
  archived = false;
  constructor() {
    makeAutoObservable(this, { sessions: observable.shallow });
  }
  get ids() {
    return [...this.sessions.values()]
      .filter((s) => s.source === 'chat' && s.archived === this.archived)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((s) => s.agentSessionId);
  }
}
export class AgentNewChatModel implements IAgentNewChatModel {
  cwd = '';
  creating = false;
  error: string | undefined = undefined;
  creation: AgentChatCreation | undefined = undefined;
  constructor() {
    makeAutoObservable(this, { creation: observable.ref });
  }
  get creationUncertain(): boolean {
    return Boolean(this.creation && !this.creation.sessionId && !this.creating);
  }
  get sessionId(): string | undefined {
    return this.creation?.sessionId;
  }
}

export interface AgentChatCreation {
  readonly cwd: string;
  readonly requestId: string;
  readonly sessionId?: string;
}
