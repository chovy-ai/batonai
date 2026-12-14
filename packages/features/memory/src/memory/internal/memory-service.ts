import { Disposable } from '@batonai/bedrock/dispose';
import {
  AGENT_ROUTER_ID,
  IAgentDataService,
  IMemoryDataService,
  type MemoryWriteInput,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import {
  type IMemoryModel,
  type IMemoryService,
  MEMORY_INDEX_PATH,
  type MemoryViewMode,
} from '../contract/memory.interface';
import { MemoryModel } from './memory-model';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class MemoryService extends Disposable implements IMemoryService {
  static readonly deps = [IAgentDataService, IMemoryDataService] as const;
  declare readonly _serviceBrand: undefined;

  private readonly state = new MemoryModel();
  readonly model: IMemoryModel = this.state;
  private agentRequestId = 0;
  private docRequestId = 0;
  private searchRequestId = 0;

  constructor(
    private readonly agentData: IAgentDataService,
    private readonly memoryData: IMemoryDataService,
  ) {
    super();
  }

  async load(): Promise<void> {
    runInAction(() => {
      this.state.loadingAgents = true;
      this.state.error = undefined;
    });
    try {
      const agents = await this.agentData.listAgents(false);
      const ordered = [...agents].sort((a, b) => {
        if (a.agentId === AGENT_ROUTER_ID && b.agentId !== AGENT_ROUTER_ID) {
          return -1;
        }
        if (b.agentId === AGENT_ROUTER_ID && a.agentId !== AGENT_ROUTER_ID) {
          return 1;
        }
        return a.name.localeCompare(b.name);
      });
      runInAction(() => {
        this.state.agents = ordered;
      });
      const current = this.state.selectedAgentId;
      const nextAgentId =
        current && ordered.some((agent) => agent.agentId === current)
          ? current
          : (ordered[0]?.agentId ?? null);
      if (nextAgentId) {
        await this.selectAgent(nextAgentId);
      } else {
        runInAction(() => {
          this.state.selectedAgentId = null;
          this.state.currentRoot = '';
          this.state.indexDocument = '';
          this.state.entries = [];
          this.state.trashEntries = [];
          this.state.selectedPath = null;
          this.state.selectedTrashPath = null;
          this.state.selectedEntry = undefined;
        });
      }
    } catch (error) {
      runInAction(() => {
        this.state.error = errorMessage(error);
      });
    } finally {
      runInAction(() => {
        this.state.loadingAgents = false;
      });
    }
  }

  async refresh(): Promise<void> {
    await this.load();
  }

  async selectAgent(agentId: string): Promise<void> {
    const requestId = ++this.agentRequestId;
    runInAction(() => {
      this.state.selectedAgentId = agentId;
      this.state.loadingEntries = true;
      this.state.error = undefined;
      this.state.searchQuery = '';
      this.state.searchHits = [];
      this.state.selectedTrashPath = null;
    });
    try {
      const [indexData, entries, trash] = await Promise.all([
        this.memoryData.getIndex(agentId),
        this.memoryData.list(agentId),
        this.memoryData.listTrash(agentId),
      ]);
      if (requestId !== this.agentRequestId) {
        return;
      }
      runInAction(() => {
        this.state.currentRoot = indexData.root;
        this.state.indexDocument = indexData.index;
        this.state.entries = [...entries];
        this.state.trashEntries = [...trash];
      });
      const prevPath = this.state.selectedPath;
      const keepPrev =
        prevPath === MEMORY_INDEX_PATH ||
        (prevPath !== null && entries.some((entry) => entry.path === prevPath));
      if (keepPrev && prevPath) {
        await this.selectPath(prevPath);
      } else if (entries[0]) {
        await this.selectPath(entries[0].path);
      } else if (indexData.index.length > 0) {
        await this.selectPath(MEMORY_INDEX_PATH);
      } else {
        runInAction(() => {
          this.state.selectedPath = null;
          this.state.selectedEntry = undefined;
        });
      }
    } catch (error) {
      if (requestId !== this.agentRequestId) {
        return;
      }
      runInAction(() => {
        this.state.error = errorMessage(error);
      });
    } finally {
      if (requestId === this.agentRequestId) {
        runInAction(() => {
          this.state.loadingEntries = false;
        });
      }
    }
  }

  setViewMode(mode: MemoryViewMode): void {
    runInAction(() => {
      this.state.viewMode = mode;
      if (mode === 'active') {
        this.state.selectedTrashPath = null;
      }
    });
    if (mode === 'trash' && this.state.trashEntries[0]) {
      void this.selectTrash(this.state.trashEntries[0].trashPath);
    } else if (mode === 'active' && this.state.selectedPath) {
      void this.selectPath(this.state.selectedPath);
    }
  }

  async selectPath(path: string): Promise<void> {
    const agentId = this.state.selectedAgentId;
    if (!agentId) {
      return;
    }
    const requestId = ++this.docRequestId;
    runInAction(() => {
      this.state.viewMode = 'active';
      this.state.selectedPath = path;
      this.state.selectedTrashPath = null;
      this.state.error = undefined;
    });
    if (path === MEMORY_INDEX_PATH) {
      runInAction(() => {
        this.state.loadingDocument = false;
        this.state.selectedEntry = {
          path: MEMORY_INDEX_PATH,
          title: 'MEMORY.md',
          description: '',
          body: this.state.indexDocument,
          source: 'system',
          document: this.state.indexDocument,
          size: this.state.indexDocument.length,
        };
      });
      return;
    }
    runInAction(() => {
      this.state.loadingDocument = true;
    });
    try {
      const entry = await this.memoryData.read(agentId, path);
      if (requestId !== this.docRequestId) {
        return;
      }
      runInAction(() => {
        this.state.selectedEntry = entry;
      });
    } catch (error) {
      if (requestId !== this.docRequestId) {
        return;
      }
      runInAction(() => {
        this.state.error = errorMessage(error);
      });
    } finally {
      if (requestId === this.docRequestId) {
        runInAction(() => {
          this.state.loadingDocument = false;
        });
      }
    }
  }

  async selectTrash(trashPath: string): Promise<void> {
    const agentId = this.state.selectedAgentId;
    if (!agentId) {
      return;
    }
    const requestId = ++this.docRequestId;
    runInAction(() => {
      this.state.viewMode = 'trash';
      this.state.selectedTrashPath = trashPath;
      this.state.loadingDocument = true;
      this.state.error = undefined;
    });
    try {
      const entry = await this.memoryData.readTrash(agentId, trashPath);
      if (requestId !== this.docRequestId) {
        return;
      }
      runInAction(() => {
        this.state.selectedEntry = entry;
      });
    } catch (error) {
      if (requestId !== this.docRequestId) {
        return;
      }
      runInAction(() => {
        this.state.error = errorMessage(error);
      });
    } finally {
      if (requestId === this.docRequestId) {
        runInAction(() => {
          this.state.loadingDocument = false;
        });
      }
    }
  }

  async search(query: string): Promise<void> {
    const agentId = this.state.selectedAgentId;
    const requestId = ++this.searchRequestId;
    const trimmed = query.trim();
    runInAction(() => {
      this.state.searchQuery = query;
      if (!trimmed || !agentId) {
        this.state.searchHits = [];
        this.state.searching = false;
      } else {
        this.state.searching = true;
      }
    });
    if (!trimmed || !agentId) {
      return;
    }
    try {
      const hits = await this.memoryData.search(agentId, trimmed);
      if (requestId !== this.searchRequestId) {
        return;
      }
      runInAction(() => {
        this.state.searchHits = [...hits];
      });
    } catch (error) {
      if (requestId !== this.searchRequestId) {
        return;
      }
      runInAction(() => {
        this.state.error = errorMessage(error);
      });
    } finally {
      if (requestId === this.searchRequestId) {
        runInAction(() => {
          this.state.searching = false;
        });
      }
    }
  }

  async createEntry(
    input: Omit<MemoryWriteInput, 'update' | 'expectedUpdatedAt'>,
  ): Promise<boolean> {
    const agentId = this.state.selectedAgentId;
    if (!agentId) {
      return false;
    }
    runInAction(() => {
      this.state.mutating = true;
      this.state.error = undefined;
    });
    try {
      const created = await this.memoryData.write(agentId, { ...input, update: false });
      await this.selectAgent(agentId);
      await this.selectPath(created.path);
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.error = errorMessage(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.state.mutating = false;
      });
    }
  }

  async saveDocument(path: string, document: string): Promise<boolean> {
    const agentId = this.state.selectedAgentId;
    if (!agentId) {
      return false;
    }
    runInAction(() => {
      this.state.mutating = true;
      this.state.error = undefined;
    });
    try {
      const updated = await this.memoryData.writeDocument(
        agentId,
        path,
        document,
        this.state.selectedEntry?.path === path ? this.state.selectedEntry.updatedAt : undefined,
      );
      runInAction(() => {
        this.state.selectedEntry = updated;
      });
      const [indexData, entries] = await Promise.all([
        this.memoryData.getIndex(agentId),
        this.memoryData.list(agentId),
      ]);
      runInAction(() => {
        this.state.indexDocument = indexData.index;
        this.state.entries = [...entries];
      });
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.error = errorMessage(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.state.mutating = false;
      });
    }
  }

  async deleteEntry(path: string): Promise<boolean> {
    const agentId = this.state.selectedAgentId;
    if (!agentId) {
      return false;
    }
    runInAction(() => {
      this.state.mutating = true;
      this.state.error = undefined;
    });
    try {
      await this.memoryData.delete(agentId, path);
      await this.selectAgent(agentId);
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.error = errorMessage(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.state.mutating = false;
      });
    }
  }

  async restoreTrash(trashPath: string): Promise<boolean> {
    const agentId = this.state.selectedAgentId;
    if (!agentId) {
      return false;
    }
    runInAction(() => {
      this.state.mutating = true;
      this.state.error = undefined;
    });
    try {
      const restored = await this.memoryData.restore(agentId, trashPath);
      await this.selectAgent(agentId);
      await this.selectPath(restored.path);
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.error = errorMessage(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.state.mutating = false;
      });
    }
  }

  async clearMemory(): Promise<boolean> {
    const agentId = this.state.selectedAgentId;
    if (!agentId) {
      return false;
    }
    runInAction(() => {
      this.state.mutating = true;
      this.state.error = undefined;
    });
    try {
      await this.memoryData.clear(agentId);
      await this.selectAgent(agentId);
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.error = errorMessage(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.state.mutating = false;
      });
    }
  }
}
