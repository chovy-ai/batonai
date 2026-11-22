import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { AgentInput, AgentProvider } from '../agent-data/agent-data.interface';

export interface AgentDraft {
  readonly step: 1 | 2;
  readonly provider?: AgentProvider;
  readonly input: Omit<AgentInput, 'provider'>;
  readonly skillIds: readonly string[];
  readonly disabledSkillIds?: readonly string[];
  readonly disabledRuntimeSkills?: readonly string[];
}

/** Reads, replaces and deletes a create-agent draft synchronously in the desktop profile. Storage failures reach the caller so writes cannot silently consume input. */
export interface IAgentDraftDataService extends BrandedService {
  readDraft(key: string): AgentDraft | undefined;
  writeDraft(key: string, draft: AgentDraft): void;
  deleteDraft(key: string): void;
}
export const IAgentDraftDataService =
  createServiceId<IAgentDraftDataService>()('agentDraftDataService');
