import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { AgentMemoryService } from '@batonai/proto/daemon/v1/agent-memory';
import type {
  IMemoryDataService,
  MemoryEntry,
  MemoryHit,
  MemoryIndex,
  MemoryTrashEntry,
  MemoryWriteInput,
} from '../contract/memory-data.interface';
import {
  encodeOptionalTimestamp,
  mapMemoryEntryData,
  mapMemoryIndexData,
  mapMemoryListData,
  mapMemorySearchData,
  mapMemoryTrashListData,
} from './memory-data-mapper';

export class MemoryDataService extends Disposable implements IMemoryDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  private client() {
    return this.transport.createClient(AgentMemoryService);
  }

  async getIndex(agentId: string, signal?: AbortSignal): Promise<MemoryIndex> {
    const client = await this.client();
    return mapMemoryIndexData(await client.getMemoryIndex({ agentId }, { signal }));
  }

  async list(agentId: string, signal?: AbortSignal): Promise<readonly MemoryEntry[]> {
    const client = await this.client();
    return mapMemoryListData(await client.listMemory({ agentId }, { signal }));
  }

  async read(agentId: string, path: string, signal?: AbortSignal): Promise<MemoryEntry> {
    const client = await this.client();
    return mapMemoryEntryData(await client.readMemory({ agentId, path }, { signal }));
  }

  async search(
    agentId: string,
    query: string,
    signal?: AbortSignal,
  ): Promise<readonly MemoryHit[]> {
    const client = await this.client();
    return mapMemorySearchData(await client.searchMemory({ agentId, query }, { signal }));
  }

  async write(agentId: string, input: MemoryWriteInput): Promise<MemoryEntry> {
    const client = await this.client();
    return mapMemoryEntryData(
      await client.writeMemory({
        agentId,
        entry: {
          path: input.path,
          title: input.title,
          description: input.description,
          body: input.body,
          update: Boolean(input.update),
          expectedUpdatedAt: encodeOptionalTimestamp(input.expectedUpdatedAt),
        },
      }),
    );
  }

  async writeDocument(
    agentId: string,
    path: string,
    document: string,
    expectedUpdatedAt?: string,
  ): Promise<MemoryEntry> {
    const client = await this.client();
    return mapMemoryEntryData(
      await client.writeMemoryDocument({
        agentId,
        path,
        document,
        expectedUpdatedAt: encodeOptionalTimestamp(expectedUpdatedAt),
      }),
    );
  }

  async delete(agentId: string, path: string): Promise<void> {
    const client = await this.client();
    await client.deleteMemory({ agentId, path });
  }

  async listTrash(agentId: string, signal?: AbortSignal): Promise<readonly MemoryTrashEntry[]> {
    const client = await this.client();
    return mapMemoryTrashListData(await client.listTrash({ agentId }, { signal }));
  }

  async readTrash(agentId: string, trashPath: string, signal?: AbortSignal): Promise<MemoryEntry> {
    const client = await this.client();
    return mapMemoryEntryData(await client.readTrash({ agentId, trashPath }, { signal }));
  }

  async restore(agentId: string, trashPath: string): Promise<MemoryEntry> {
    const client = await this.client();
    return mapMemoryEntryData(await client.restoreMemory({ agentId, trashPath }));
  }

  async clear(agentId: string): Promise<void> {
    const client = await this.client();
    await client.clearMemory({ agentId });
  }
}
