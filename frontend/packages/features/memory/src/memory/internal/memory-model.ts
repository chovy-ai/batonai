import type {
  AgentDefinition,
  MemoryEntry,
  MemoryHit,
  MemoryTrashEntry,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import type { IMemoryModel, MemoryTreeNode, MemoryViewMode } from '../contract/memory.interface';
import { buildMemoryFileTree } from './memory-tree';

export class MemoryModel implements IMemoryModel {
  agents: AgentDefinition[] = [];
  selectedAgentId: string | null = null;
  currentRoot = '';
  indexDocument = '';
  viewMode: MemoryViewMode = 'active';
  entries: MemoryEntry[] = [];
  trashEntries: MemoryTrashEntry[] = [];
  searchQuery = '';
  searchHits: MemoryHit[] = [];
  searching = false;
  selectedPath: string | null = null;
  selectedTrashPath: string | null = null;
  selectedEntry?: MemoryEntry = undefined;
  loadingAgents = false;
  loadingEntries = false;
  loadingDocument = false;
  mutating = false;
  error?: string = undefined;

  constructor() {
    makeAutoObservable(this, {
      agents: observable.ref,
      entries: observable.ref,
      trashEntries: observable.ref,
      searchHits: observable.ref,
      selectedEntry: observable.ref,
    });
  }

  get selectedAgent(): AgentDefinition | undefined {
    if (!this.selectedAgentId) {
      return undefined;
    }
    return this.agents.find((agent) => agent.agentId === this.selectedAgentId);
  }

  get fileTree(): readonly MemoryTreeNode[] {
    return buildMemoryFileTree(this.entries, this.indexDocument.length > 0);
  }
}
