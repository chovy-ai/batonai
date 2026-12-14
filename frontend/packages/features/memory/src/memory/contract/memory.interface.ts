import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import {
  AGENT_ROUTER_ID,
  type AgentDefinition,
  type MemoryEntry,
  type MemoryHit,
  type MemoryTrashEntry,
  type MemoryWriteInput,
} from '@batonai/data-service';

export {
  AGENT_ROUTER_ID,
  type AgentDefinition,
  type MemoryEntry,
  type MemoryHit,
  type MemoryTrashEntry,
  type MemoryWriteInput,
};

export const MEMORY_INDEX_PATH = 'MEMORY.md' as const;

export type MemoryViewMode = 'active' | 'trash';

export interface MemoryTreeNode {
  readonly kind: 'directory' | 'file';
  readonly name: string;
  readonly path: string;
  readonly title?: string;
  readonly size: number;
  readonly updatedAt?: string;
  readonly children: readonly MemoryTreeNode[];
}

export interface IMemoryModel {
  readonly agents: readonly AgentDefinition[];
  readonly selectedAgentId: string | null;
  readonly selectedAgent?: AgentDefinition;
  readonly currentRoot: string;
  readonly indexDocument: string;
  readonly viewMode: MemoryViewMode;
  readonly entries: readonly MemoryEntry[];
  readonly fileTree: readonly MemoryTreeNode[];
  readonly trashEntries: readonly MemoryTrashEntry[];
  readonly searchQuery: string;
  readonly searchHits: readonly MemoryHit[];
  readonly searching: boolean;
  readonly selectedPath: string | null;
  readonly selectedTrashPath: string | null;
  readonly selectedEntry?: MemoryEntry;
  readonly loadingAgents: boolean;
  readonly loadingEntries: boolean;
  readonly loadingDocument: boolean;
  readonly mutating: boolean;
  readonly error?: string;
}

/** Manages per-agent Markdown memory browsing, search, creation, editing, deletion, trash restoration, and clearing. */
export interface IMemoryService extends BrandedService {
  readonly model: IMemoryModel;
  load(): Promise<void>;
  refresh(): Promise<void>;
  selectAgent(agentId: string): Promise<void>;
  setViewMode(mode: MemoryViewMode): void;
  selectPath(path: string): Promise<void>;
  selectTrash(trashPath: string): Promise<void>;
  search(query: string): Promise<void>;
  createEntry(input: Omit<MemoryWriteInput, 'update' | 'expectedUpdatedAt'>): Promise<boolean>;
  saveDocument(path: string, document: string): Promise<boolean>;
  deleteEntry(path: string): Promise<boolean>;
  restoreTrash(trashPath: string): Promise<boolean>;
  clearMemory(): Promise<boolean>;
}

export const IMemoryService = createServiceId<IMemoryService>()('memoryService');
