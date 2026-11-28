import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export interface MemoryEntry {
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly body: string;
  readonly source: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly document: string;
  /** UTF-8 bytes of the stored file, also supplied when list entries omit document text. */
  readonly size: number;
}

export interface MemoryTrashEntry {
  readonly trashPath: string;
  readonly originalPath: string;
  readonly title: string;
  readonly deletedAt: string;
}

export interface MemoryHit {
  readonly path: string;
  readonly title: string;
  readonly snippet: string;
}

export interface MemoryIndex {
  readonly index: string;
  readonly root: string;
}

export type MemoryWrite = Pick<MemoryEntry, 'path' | 'title' | 'description' | 'body'> & {
  readonly update: boolean;
  readonly expectedUpdatedAt?: string;
};

export class AgentMemoryDataError extends Error {
  readonly kind = 'invalid-response';
  constructor(options?: ErrorOptions) {
    super('Invalid agent memory response', options);
  }
}

/** Reads and changes daemon memory through independent requests. Optional versions preserve protobuf timestamp precision. Invalid payloads reject with AgentMemoryDataError, and request failures propagate unchanged. */
export interface IAgentMemoryDataService extends BrandedService {
  getMemoryIndex(agentId: string, signal?: AbortSignal): Promise<MemoryIndex>;
  listMemory(agentId: string, signal?: AbortSignal): Promise<MemoryEntry[]>;
  readMemory(agentId: string, path: string, signal?: AbortSignal): Promise<MemoryEntry>;
  searchMemory(agentId: string, query: string, signal?: AbortSignal): Promise<MemoryHit[]>;
  writeMemory(agentId: string, entry: MemoryWrite): Promise<MemoryEntry>;
  writeMemoryDocument(
    agentId: string,
    path: string,
    document: string,
    expectedUpdatedAt?: string,
  ): Promise<MemoryEntry>;
  deleteMemory(agentId: string, path: string): Promise<void>;
  listTrash(agentId: string, signal?: AbortSignal): Promise<MemoryTrashEntry[]>;
  readTrash(agentId: string, trashPath: string, signal?: AbortSignal): Promise<MemoryEntry>;
  restoreMemory(agentId: string, trashPath: string): Promise<MemoryEntry>;
  clearMemory(agentId: string): Promise<void>;
}
export const IAgentMemoryDataService =
  createServiceId<IAgentMemoryDataService>()('agentMemoryDataService');
