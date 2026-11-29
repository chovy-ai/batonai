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
  constructor() {
    makeAutoObservable(this);
  }
}
