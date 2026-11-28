import type { MemoryEntry, MemoryHit, MemoryIndex, MemoryTrashEntry } from '@batonai/data-service';
import { StatusCode } from '@batonai/infra';
import { makeAutoObservable, observable } from 'mobx';
import type {
  AgentError,
  IAgentMemoryModel,
  LoadStatus,
  MemorySelection,
} from '../agent.interface';
import { LoadModel } from './load-model';

export class AgentMemoryModel implements IAgentMemoryModel {
  index: MemoryIndex | undefined = undefined;
  entries: readonly MemoryEntry[] = [];
  trash: readonly MemoryTrashEntry[] = [];
  selected: MemorySelection = { kind: 'index' };
  selectedEntry: MemoryEntry | undefined = undefined;
  readonly selectionLoad = new LoadModel();
  readonly searchLoad = new LoadModel();
  document = '';
  saving = false;
  conflict = false;
  query = '';
  hits: readonly MemoryHit[] = [];
  status: LoadStatus = 'idle';
  error: AgentError | undefined = undefined;

  constructor() {
    makeAutoObservable(this, {
      index: observable.ref,
      entries: observable.ref,
      trash: observable.ref,
      selected: observable.ref,
      selectedEntry: observable.ref,
      hits: observable.ref,
      selectionLoad: false,
      searchLoad: false,
      error: observable.ref,
    });
  }

  get recentEntries(): readonly MemoryEntry[] {
    return [...this.entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  get totalBytes(): number {
    return this.entries.reduce((sum, entry) => sum + entry.size, 0);
  }

  get invalidDocument(): boolean {
    return this.selectionLoad.error?.code === StatusCode.invalidMemory;
  }

  get categories(): ReadonlyMap<string, readonly MemoryEntry[]> {
    const map = new Map<string, MemoryEntry[]>();
    for (const entry of this.entries) {
      const category = entry.path.split('/')[0] ?? '';
      const group = map.get(category);
      if (group) {
        group.push(entry);
      } else {
        map.set(category, [entry]);
      }
    }
    return map;
  }

  get baseUpdatedAt(): string | undefined {
    return this.selected.kind === 'entry' ? this.selectedEntry?.updatedAt : undefined;
  }

  get documentBytes(): number {
    return new TextEncoder().encode(this.document).byteLength;
  }

  get dirty(): boolean {
    return (
      this.selected.kind === 'entry' &&
      this.selectedEntry !== undefined &&
      this.document !== this.selectedEntry.document
    );
  }
}
