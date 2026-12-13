import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export interface MemoryEntry {
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly body: string;
  readonly source: string;
  readonly createdAt?: string;
  readonly updatedAt?: string;
  /** Full Markdown file including YAML frontmatter (returned by read/readTrash/writeDocument). */
  readonly document: string;
  readonly size: number;
}

export interface MemoryIndex {
  readonly index: string;
  readonly root: string;
}

export interface MemoryHit {
  readonly path: string;
  readonly title: string;
  readonly snippet: string;
}

export interface MemoryTrashEntry {
  readonly trashPath: string;
  readonly originalPath: string;
  readonly title: string;
  readonly deletedAt?: string;
}

export interface MemoryWriteInput {
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly body: string;
  readonly update?: boolean;
  readonly expectedUpdatedAt?: string;
}

export class MemoryDataError extends Error {
  readonly kind = 'invalid-response';
  constructor(options?: ErrorOptions) {
    super('Invalid memory response', options);
    this.name = 'MemoryDataError';
  }
}

/** Reads, searches, edits, trashes, restores, and clears per-agent Markdown memory through daemon AgentMemoryService RPCs. */
export interface IMemoryDataService extends BrandedService {
  getIndex(agentId: string, signal?: AbortSignal): Promise<MemoryIndex>;
  list(agentId: string, signal?: AbortSignal): Promise<readonly MemoryEntry[]>;
  read(agentId: string, path: string, signal?: AbortSignal): Promise<MemoryEntry>;
  search(agentId: string, query: string, signal?: AbortSignal): Promise<readonly MemoryHit[]>;
  write(agentId: string, input: MemoryWriteInput): Promise<MemoryEntry>;
  writeDocument(
    agentId: string,
    path: string,
    document: string,
    expectedUpdatedAt?: string,
  ): Promise<MemoryEntry>;
  delete(agentId: string, path: string): Promise<void>;
  listTrash(agentId: string, signal?: AbortSignal): Promise<readonly MemoryTrashEntry[]>;
  readTrash(agentId: string, trashPath: string, signal?: AbortSignal): Promise<MemoryEntry>;
  restore(agentId: string, trashPath: string): Promise<MemoryEntry>;
  clear(agentId: string): Promise<void>;
}

export const IMemoryDataService = createServiceId<IMemoryDataService>()('memoryDataService');
