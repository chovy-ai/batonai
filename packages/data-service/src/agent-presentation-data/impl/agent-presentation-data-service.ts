import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService } from '@batonai/infra';
import { z } from 'zod';
import { agentProvider } from '../../common/agent-response';
import type {
  AgentInspectorLayout,
  IAgentPresentationDataService,
  ListDisplay,
} from '../agent-presentation-data.interface';

const inspectorKey = 'agent-inspector-layout:v1';
const inspector = z.object({ open: z.boolean(), width: z.number() });
const direction = z.enum(['asc', 'desc']);
const schemas: { [List in keyof ListDisplay]: z.ZodType<ListDisplay[List]> } = {
  agents: z.object({
    scope: z.enum(['active', 'archived']),
    sort: z.object({ field: z.enum(['created_at', 'name']), direction }),
    columns: z.array(z.enum(['status', 'provider', 'model', 'created_at'])),
    filters: z.object({
      providers: z.array(agentProvider),
      statuses: z.array(z.enum(['available', 'provider_not_installed', 'archived'])),
    }),
  }),
  skills: z.object({
    sort: z.object({ field: z.enum(['name', 'created_at', 'updated_at']), direction }),
    columns: z.array(z.enum(['agents', 'updated_at', 'created_at'])),
    filters: z.object({ agentIds: z.array(z.string()) }),
  }),
};

export class AgentPresentationDataService
  extends Disposable
  implements IAgentPresentationDataService
{
  static readonly deps = [IAppStorageService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly storage: IAppStorageService) {
    super();
  }

  readInspectorLayout(): AgentInspectorLayout | undefined {
    const value = this.storage.read(inspectorKey);
    return value === null ? undefined : inspector.parse(JSON.parse(value));
  }

  writeInspectorLayout(layout: AgentInspectorLayout): void {
    this.storage.write(inspectorKey, JSON.stringify(inspector.parse(layout)));
  }

  readListDisplay<K extends keyof ListDisplay>(list: K): ListDisplay[K] | undefined {
    const value = this.storage.read(`agent-list-display:v1:${list}`);
    return value === null ? undefined : schemas[list].parse(JSON.parse(value));
  }

  writeListDisplay<K extends keyof ListDisplay>(list: K, display: ListDisplay[K]): void {
    this.storage.write(
      `agent-list-display:v1:${list}`,
      JSON.stringify(schemas[list].parse(display)),
    );
  }
}
