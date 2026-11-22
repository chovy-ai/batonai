import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { Provider } from '../agent-conversation-data/agent-conversation-data.interface';

export interface ProviderRuntime {
  provider: Provider;
  available: boolean;
  version: string;
  command: string;
  reason?: string;
}

export interface ProviderModel {
  id: string;
  name: string;
  description: string;
  isDefault: boolean;
  reasoningEfforts: { id: string; description: string }[];
  defaultReasoningEffort: string;
  serviceTiers: { id: string; name: string; description: string }[];
}

/** Queries installed providers and model capabilities. Request failures propagate to the caller. */
export interface IProviderDataService extends BrandedService {
  listProviders(): Promise<ProviderRuntime[]>;
  listModels(provider: Provider): Promise<ProviderModel[]>;
}

export const IProviderDataService = createServiceId<IProviderDataService>()('providerDataService');
