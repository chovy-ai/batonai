import type { Agent, AgentStatus, ListDisplay, ProviderRuntime } from '@batonai/data-service';
import { computed, makeAutoObservable, observable } from 'mobx';
import type { AgentError, IAgentListModel, LoadStatus } from '../agent.interface';
import { compareListRows, matchesQuery } from './list-display';

export class AgentListModel implements IAgentListModel {
  readonly agents = new Map<string, Agent>();
  status: LoadStatus = 'idle';
  error: AgentError | undefined = undefined;
  display: ListDisplay['agents'] = {
    scope: 'active',
    sort: { field: 'created_at', direction: 'desc' },
    columns: ['status', 'provider', 'model'],
    filters: { providers: [], statuses: [] },
  };
  query = '';

  constructor(readonly providerCatalog: { readonly providers: readonly ProviderRuntime[] }) {
    makeAutoObservable(this, {
      agents: observable.shallow,
      display: observable.ref,
      error: observable.ref,
      activeIds: computed.struct,
      ids: computed.struct,
      providerCatalog: false,
    });
  }

  get catalog(): readonly Agent[] {
    return [...this.agents.values()];
  }

  get scope(): IAgentListModel['scope'] {
    return this.display.scope;
  }

  get activeIds(): readonly string[] {
    return [...this.agents.values()]
      .filter((agent) => !agent.archivedAt)
      .map((agent) => agent.agentId);
  }

  get archivedCount(): number {
    return this.agents.size - this.activeIds.length;
  }

  get statuses(): ReadonlyMap<string, AgentStatus> {
    const installed = new Set<string>(
      this.providerCatalog.providers
        .filter((provider) => provider.available)
        .map((provider) => provider.provider),
    );
    return new Map(
      [...this.agents.values()].map((agent) => [
        agent.agentId,
        agent.archivedAt
          ? 'archived'
          : installed.has(agent.provider)
            ? 'available'
            : 'provider_not_installed',
      ]),
    );
  }

  get ids(): readonly string[] {
    const { providers, statuses } = this.display.filters;
    const query = this.query.trim().toLowerCase();
    const byId = this.statuses;
    return [...this.agents.values()]
      .filter(
        (agent) =>
          Boolean(agent.archivedAt) === (this.scope === 'archived') &&
          (!providers.length || providers.includes(agent.provider)) &&
          (!statuses.length || statuses.some((status) => status === byId.get(agent.agentId))) &&
          matchesQuery(query, agent.name, agent.description),
      )
      .sort(
        (a, b) => compareListRows(a, b, this.display.sort) || a.agentId.localeCompare(b.agentId),
      )
      .map((agent) => agent.agentId);
  }
}
