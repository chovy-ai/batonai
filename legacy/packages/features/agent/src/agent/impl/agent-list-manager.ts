import { Disposable, makeSafeDisposable } from '@batonai/bedrock/dispose';
import { type Agent, IAgentDataService } from '@batonai/data-service';
import { StatusCode } from '@batonai/infra';
import { runInAction } from 'mobx';
import { agentError, agentFailure, type ReportError } from './agent-error';
import type { AgentListModel } from './agent-list-model';

export class AgentListManager extends Disposable {
  static readonly deps = [IAgentDataService] as const;
  private readonly queues = new Map<string, Promise<unknown>>();
  private request: AbortController | undefined;

  constructor(
    readonly model: AgentListModel,
    private readonly report: ReportError,
    private readonly data: IAgentDataService,
  ) {
    super();
    this._register(makeSafeDisposable(() => this.request?.abort()));
  }

  async refresh(): Promise<void> {
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    const before = new Map(this.model.agents);
    runInAction(() => {
      this.model.status = 'loading';
      this.model.error = undefined;
    });
    try {
      const [active, archived] = await Promise.all([
        this.data.listAgents(false, request.signal),
        this.data.listAgents(true, request.signal),
      ]);
      if (request.signal.aborted) {
        return;
      }
      const next = new Map([...active, ...archived].map((agent) => [agent.agentId, agent]));
      runInAction(() => {
        for (const [id, prior] of before) {
          if (!next.has(id) && this.model.agents.get(id) === prior) {
            this.model.agents.delete(id);
          }
        }
        for (const [id, agent] of next) {
          if (this.model.agents.get(id) === before.get(id)) {
            this.model.agents.set(id, agent);
          }
        }
        this.model.status = 'ready';
      });
    } catch (cause) {
      if (!request.signal.aborted) {
        const error = agentError(cause);
        runInAction(() => {
          this.model.status = 'error';
          this.model.error = error;
        });
        this.report({ error });
      }
    }
  }

  put(agent: Agent): void {
    runInAction(() => this.model.agents.set(agent.agentId, agent));
  }

  async read(agentId: string, signal: AbortSignal): Promise<void> {
    const previous = this.model.agents.get(agentId);
    const latest = await this.data.getAgent(agentId, signal);
    if (!signal.aborted && this.model.agents.get(agentId) === previous) {
      this.put(latest);
    }
  }

  requireEditable(agentId: string): Agent | undefined {
    const agent = this.model.agents.get(agentId);
    if (agent?.archivedAt) {
      throw agentFailure(StatusCode.agentArchived);
    }
    return agent;
  }

  mutate<T>(agentId: string, operation: (agent: Agent) => Promise<T>, refresh = false): Promise<T> {
    return this.enqueue(agentId, async () => {
      const cached = this.requireEditable(agentId);
      const agent = cached && !refresh ? cached : await this.data.getAgent(agentId);
      if (agent !== cached) {
        this.put(agent);
      }
      this.requireEditable(agentId);
      return operation(agent);
    });
  }

  write(
    agentId: string,
    operation: (agent: Agent) => Promise<Agent>,
    refresh = false,
  ): Promise<void> {
    return this.mutate(agentId, async (agent) => this.put(await operation(agent)), refresh);
  }

  changeArchive(agentId: string, archive: boolean): Promise<void> {
    return this.enqueue(agentId, async () => {
      if (archive && !this.requireEditable(agentId)) {
        this.put(await this.data.getAgent(agentId));
        this.requireEditable(agentId);
      }
      const agent = await (archive
        ? this.data.archiveAgent(agentId)
        : this.data.restoreAgent(agentId));
      this.put(agent);
    });
  }

  private enqueue<T>(agentId: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(agentId);
    const task = (previous ?? Promise.resolve()).then(operation, operation);
    const result = task.finally(() => {
      if (this.queues.get(agentId) === result) {
        this.queues.delete(agentId);
      }
    });
    this.queues.set(agentId, result);
    return result;
  }
}
