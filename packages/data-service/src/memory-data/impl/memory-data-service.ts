import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import {
  type IMemoryDataService,
  MemoryDataError,
  type MemoryOwnerKind,
  type MemorySettings,
  type MemoryStoreTarget,
} from '../memory-data.interface';

// Temporary stub while the frontend migrates from dreaming MemoryService to AgentMemoryService in step 6.
export class MemoryDataService extends Disposable implements IMemoryDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async listStores(_signal?: AbortSignal) {
    void this.transport;
    return [];
  }

  async listFiles(_ownerKind: MemoryOwnerKind, _ownerId: string, _signal?: AbortSignal) {
    return { root: '', files: [] };
  }

  async readFile(
    _ownerKind: MemoryOwnerKind,
    _ownerId: string,
    _path: string,
    _signal?: AbortSignal,
  ): Promise<never> {
    throw new MemoryDataError({
      cause: 'Dreaming memory service removed; migrated to AgentMemoryService.',
    });
  }

  async getSettings(_signal?: AbortSignal): Promise<MemorySettings> {
    return {
      dreamingProvider: '',
      dreamingModel: '',
      dreamingReasoningEffort: '',
      dreamingHour: 3,
    };
  }

  async updateSettings(settings: MemorySettings): Promise<MemorySettings> {
    return settings;
  }

  async listDreamingRuns(_ownerKind: MemoryOwnerKind, _ownerId: string, _signal?: AbortSignal) {
    return { runs: [] };
  }

  async runDreaming(_target?: MemoryStoreTarget) {
    return 0;
  }
}
