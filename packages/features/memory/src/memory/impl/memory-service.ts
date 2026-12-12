import { Disposable } from '@batonai/bedrock/dispose';
import { IMemoryDataService, IProviderDataService } from '@batonai/data-service';
import { runInAction } from 'mobx';
import type {
  IMemoryModel,
  IMemoryService,
  MemoryOwnerKind,
  MemorySettings,
  Provider,
} from '../memory.interface';
import { MemoryModel } from './memory-model';
import { memoryStoreKey } from './memory-tree';

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function isProvider(value: string): value is Provider {
  return value === 'claude' || value === 'codex' || value === 'antigravity';
}

export class MemoryService extends Disposable implements IMemoryService {
  static readonly deps = [IMemoryDataService, IProviderDataService] as const;
  declare readonly _serviceBrand: undefined;

  private readonly state = new MemoryModel();
  readonly model: IMemoryModel = this.state;

  private storeController?: AbortController;
  private fileController?: AbortController;

  constructor(
    private readonly memoryData: IMemoryDataService,
    private readonly providerData: IProviderDataService,
  ) {
    super();
    this._register({
      dispose: () => {
        this.storeController?.abort();
        this.fileController?.abort();
      },
    });
  }

  async load(): Promise<void> {
    runInAction(() => {
      this.state.loadingStores = true;
      this.state.error = undefined;
    });
    try {
      const [stores, settings, providers] = await Promise.all([
        this.memoryData.listStores(),
        this.memoryData.getSettings(),
        this.providerData.listProviders().catch(() => []),
      ]);
      runInAction(() => {
        this.state.stores = [...stores];
        this.state.settings = settings;
        this.state.providers = [...providers];
        this.state.loadingStores = false;
      });

      if (isProvider(settings.dreamingProvider)) {
        void this.loadProviderModels(settings.dreamingProvider);
      }

      const active = this.state.selectedStore ?? stores[0];
      if (active) {
        await this.selectStore(active.ownerKind, active.ownerId);
      } else {
        runInAction(() => {
          this.state.selectedStoreKey = null;
          this.state.currentRoot = '';
          this.state.files = [];
          this.state.selectedFilePath = null;
          this.state.fileContent = undefined;
          this.state.dreamingHistory = undefined;
        });
      }
    } catch (error) {
      runInAction(() => {
        this.state.loadingStores = false;
        this.state.error = formatError(error);
      });
    }
  }

  async refresh(): Promise<void> {
    await this.load();
  }

  async selectStore(ownerKind: MemoryOwnerKind, ownerId: string): Promise<void> {
    this.storeController?.abort();
    const controller = new AbortController();
    this.storeController = controller;

    const key = memoryStoreKey(ownerKind, ownerId);
    const sameStore = this.state.selectedStoreKey === key;
    const previousPath = sameStore ? this.state.selectedFilePath : null;

    runInAction(() => {
      this.state.selectedStoreKey = key;
      this.state.loadingFiles = true;
      this.state.error = undefined;
      if (!sameStore) {
        this.state.files = [];
        this.state.selectedFilePath = null;
        this.state.fileContent = undefined;
        this.state.dreamingHistory = undefined;
      }
    });

    try {
      const [listing, history] = await Promise.all([
        this.memoryData.listFiles(ownerKind, ownerId, controller.signal),
        this.memoryData.listDreamingRuns(ownerKind, ownerId, controller.signal),
      ]);
      if (controller.signal.aborted) {
        return;
      }
      runInAction(() => {
        this.state.currentRoot = listing.root;
        this.state.files = [...listing.files];
        this.state.dreamingHistory = history;
        this.state.loadingFiles = false;
      });

      const nextPath =
        previousPath && listing.files.some((file) => file.path === previousPath)
          ? previousPath
          : (listing.files.find((file) => file.path === 'MEMORY.md')?.path ??
            listing.files[0]?.path ??
            null);

      if (nextPath) {
        await this.selectFile(nextPath);
      } else {
        runInAction(() => {
          this.state.selectedFilePath = null;
          this.state.fileContent = undefined;
        });
      }
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) {
        return;
      }
      runInAction(() => {
        this.state.loadingFiles = false;
        this.state.error = formatError(error);
      });
    }
  }

  async selectFile(path: string): Promise<void> {
    const store = this.state.selectedStore;
    if (!store) {
      return;
    }
    this.fileController?.abort();
    const controller = new AbortController();
    this.fileController = controller;

    runInAction(() => {
      this.state.selectedFilePath = path;
      this.state.loadingFileContent = true;
      this.state.error = undefined;
    });

    try {
      const content = await this.memoryData.readFile(
        store.ownerKind,
        store.ownerId,
        path,
        controller.signal,
      );
      if (controller.signal.aborted) {
        return;
      }
      runInAction(() => {
        this.state.fileContent = content;
        this.state.loadingFileContent = false;
      });
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) {
        return;
      }
      runInAction(() => {
        this.state.loadingFileContent = false;
        this.state.error = formatError(error);
      });
    }
  }

  async loadProviderModels(provider: Provider): Promise<void> {
    if (this.state.modelsByProvider[provider]) {
      return;
    }
    runInAction(() => {
      this.state.loadingModels = true;
    });
    try {
      const models = await this.providerData.listModels(provider);
      runInAction(() => {
        this.state.modelsByProvider = {
          ...this.state.modelsByProvider,
          [provider]: models,
        };
        this.state.loadingModels = false;
      });
    } catch {
      runInAction(() => {
        this.state.loadingModels = false;
      });
    }
  }

  async saveSettings(settings: MemorySettings): Promise<boolean> {
    runInAction(() => {
      this.state.savingSettings = true;
      this.state.error = undefined;
    });
    try {
      const updated = await this.memoryData.updateSettings(settings);
      runInAction(() => {
        this.state.settings = updated;
        this.state.savingSettings = false;
      });
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.savingSettings = false;
        this.state.error = formatError(error);
      });
      return false;
    }
  }

  async runDreaming(allStores = false): Promise<number> {
    const store = this.state.selectedStore;
    runInAction(() => {
      this.state.runningDreaming = true;
      this.state.error = undefined;
    });
    try {
      const queued = await this.memoryData.runDreaming(
        allStores || !store ? undefined : { ownerKind: store.ownerKind, ownerId: store.ownerId },
      );
      runInAction(() => {
        this.state.runningDreaming = false;
        this.state.lastQueuedStores = queued;
      });
      await this.refresh();
      return queued;
    } catch (error) {
      runInAction(() => {
        this.state.runningDreaming = false;
        this.state.error = formatError(error);
      });
      return 0;
    }
  }
}
