import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { AgentMemoryService } from '@batonai/proto/daemon/v1/agent-memory';
import { encodeTimestamp } from '../../common/agent-response';
import type { IAgentMemoryDataService, MemoryWrite } from '../agent-memory-data.interface';
import {
  mapMemoryData,
  memoryDocumentSchema,
  memoryEntrySchema,
  memoryHitsSchema,
  memoryIndexSchema,
  memoryListSchema,
  memoryTrashSchema,
} from './agent-memory-data-mapper';

export class AgentMemoryDataService extends Disposable implements IAgentMemoryDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async getMemoryIndex(agentId: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(AgentMemoryService);
    return mapMemoryData(memoryIndexSchema, await client.getMemoryIndex({ agentId }, { signal }));
  }

  async listMemory(agentId: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(AgentMemoryService);
    return mapMemoryData(memoryListSchema, await client.listMemory({ agentId }, { signal }))
      .entries;
  }

  async readMemory(agentId: string, path: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(AgentMemoryService);
    return mapMemoryData(
      memoryDocumentSchema,
      await client.readMemory({ agentId, path }, { signal }),
    ).entry;
  }

  async searchMemory(agentId: string, query: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(AgentMemoryService);
    return mapMemoryData(
      memoryHitsSchema,
      await client.searchMemory({ agentId, query }, { signal }),
    ).hits;
  }

  async writeMemory(agentId: string, { expectedUpdatedAt, ...entry }: MemoryWrite) {
    const client = await this.transport.createClient(AgentMemoryService);
    return mapMemoryData(
      memoryEntrySchema,
      await client.writeMemory({
        agentId,
        entry: { ...entry, expectedUpdatedAt: encodeTimestamp(expectedUpdatedAt) },
      }),
    ).entry;
  }

  async writeMemoryDocument(
    agentId: string,
    path: string,
    document: string,
    expectedUpdatedAt?: string,
  ) {
    const client = await this.transport.createClient(AgentMemoryService);
    return mapMemoryData(
      memoryDocumentSchema,
      await client.writeMemoryDocument({
        agentId,
        path,
        document,
        expectedUpdatedAt: encodeTimestamp(expectedUpdatedAt),
      }),
    ).entry;
  }

  async deleteMemory(agentId: string, path: string): Promise<void> {
    const client = await this.transport.createClient(AgentMemoryService);
    await client.deleteMemory({ agentId, path });
  }

  async listTrash(agentId: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(AgentMemoryService);
    return mapMemoryData(memoryTrashSchema, await client.listTrash({ agentId }, { signal }))
      .entries;
  }

  async readTrash(agentId: string, trashPath: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(AgentMemoryService);
    return mapMemoryData(
      memoryDocumentSchema,
      await client.readTrash({ agentId, trashPath }, { signal }),
    ).entry;
  }

  async restoreMemory(agentId: string, trashPath: string) {
    const client = await this.transport.createClient(AgentMemoryService);
    return mapMemoryData(memoryEntrySchema, await client.restoreMemory({ agentId, trashPath }))
      .entry;
  }

  async clearMemory(agentId: string): Promise<void> {
    const client = await this.transport.createClient(AgentMemoryService);
    await client.clearMemory({ agentId });
  }
}
