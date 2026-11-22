import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService } from '@batonai/infra';
import { z } from 'zod';
import { agentProvider } from '../../common/agent-response';
import { agentInputSchema } from '../../common/agent-schema';
import type { AgentDraft, IAgentDraftDataService } from '../agent-draft-data.interface';

const ids = z.array(z.string());
const draftSchema = z.object({
  step: z.union([z.literal(1), z.literal(2)]),
  provider: agentProvider.optional(),
  input: agentInputSchema.omit({ provider: true }),
  skillIds: ids,
  disabledSkillIds: ids.optional(),
  disabledRuntimeSkills: ids.optional(),
});

export class AgentDraftDataService extends Disposable implements IAgentDraftDataService {
  static readonly deps = [IAppStorageService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly storage: IAppStorageService) {
    super();
  }

  readDraft(key: string): AgentDraft | undefined {
    const value = this.storage.read(`agent-draft:v1:${key}`);
    return value === null ? undefined : draftSchema.parse(JSON.parse(value));
  }

  writeDraft(key: string, draft: AgentDraft): void {
    this.storage.write(`agent-draft:v1:${key}`, JSON.stringify(draftSchema.parse(draft)));
  }

  deleteDraft(key: string): void {
    this.storage.remove(`agent-draft:v1:${key}`);
  }
}
