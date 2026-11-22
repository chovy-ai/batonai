import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { AgentProvider } from '../agent-data/agent-data.interface';

export type AgentStatus = 'available' | 'provider_not_installed' | 'archived';
export interface ListDisplay {
  readonly agents: {
    readonly scope: 'active' | 'archived';
    readonly sort: { readonly field: 'created_at' | 'name'; readonly direction: 'asc' | 'desc' };
    readonly columns: readonly ('status' | 'provider' | 'model' | 'created_at')[];
    readonly filters: {
      readonly providers: readonly AgentProvider[];
      readonly statuses: readonly AgentStatus[];
    };
  };
  readonly skills: {
    readonly sort: {
      readonly field: 'name' | 'updated_at' | 'created_at';
      readonly direction: 'asc' | 'desc';
    };
    readonly columns: readonly ('agents' | 'updated_at' | 'created_at')[];
    readonly filters: { readonly agentIds: readonly string[] };
  };
}

/** Reads and replaces each list's display settings synchronously in the desktop profile. Storage and parse failures reach the caller. */
export interface IAgentPresentationDataService extends BrandedService {
  readListDisplay<K extends keyof ListDisplay>(list: K): ListDisplay[K] | undefined;
  writeListDisplay<K extends keyof ListDisplay>(list: K, display: ListDisplay[K]): void;
}
export const IAgentPresentationDataService = createServiceId<IAgentPresentationDataService>()(
  'agentPresentationDataService',
);
