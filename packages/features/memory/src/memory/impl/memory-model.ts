import { makeAutoObservable } from 'mobx';
import type {
  DreamingHistory,
  IMemoryModel,
  MemoryFile,
  MemoryFileContent,
  MemorySettings,
  MemoryStore,
  MemoryTreeNode,
  Provider,
  ProviderModel,
  ProviderRuntime,
} from '../memory.interface';
import { buildMemoryFileTree, memoryStoreKey } from './memory-tree';

const DEFAULT_MEMORY_SETTINGS: MemorySettings = {
  dreamingProvider: '',
  dreamingModel: '',
  dreamingReasoningEffort: '',
  dreamingHour: 3,
};

export class MemoryModel implements IMemoryModel {
  stores: MemoryStore[] = [];
  selectedStoreKey: string | null = null;
  currentRoot = '';
  files: MemoryFile[] = [];
  selectedFilePath: string | null = null;
  fileContent?: MemoryFileContent = undefined;
  dreamingHistory?: DreamingHistory = undefined;
  settings: MemorySettings = DEFAULT_MEMORY_SETTINGS;
  providers: ProviderRuntime[] = [];
  modelsByProvider: Partial<Record<Provider, readonly ProviderModel[]>> = {};
  loadingStores = false;
  loadingFiles = false;
  loadingFileContent = false;
  loadingModels = false;
  savingSettings = false;
  runningDreaming = false;
  lastQueuedStores?: number = undefined;
  error?: string = undefined;

  constructor() {
    makeAutoObservable(this);
  }

  get selectedStore(): MemoryStore | undefined {
    if (!this.selectedStoreKey) {
      return undefined;
    }
    return this.stores.find(
      (store) => memoryStoreKey(store.ownerKind, store.ownerId) === this.selectedStoreKey,
    );
  }

  get fileTree(): readonly MemoryTreeNode[] {
    return buildMemoryFileTree(this.files);
  }
}
