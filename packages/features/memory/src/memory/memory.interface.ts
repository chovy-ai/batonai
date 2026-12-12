import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type {
  DreamingHistory,
  DreamingRun,
  MemoryFile,
  MemoryFileContent,
  MemoryOwnerKind,
  MemorySettings,
  MemoryStore,
  Provider,
  ProviderModel,
  ProviderRuntime,
} from '@batonai/data-service';

export type {
  DreamingHistory,
  DreamingRun,
  MemoryFile,
  MemoryFileContent,
  MemoryOwnerKind,
  MemorySettings,
  MemoryStore,
  Provider,
  ProviderModel,
  ProviderRuntime,
};

export interface MemoryTreeNode {
  readonly kind: 'directory' | 'file';
  readonly name: string;
  readonly path: string;
  readonly size: number;
  readonly updatedAt?: string;
  readonly children: readonly MemoryTreeNode[];
}

export interface IMemoryModel {
  readonly stores: readonly MemoryStore[];
  readonly selectedStoreKey: string | null;
  readonly selectedStore?: MemoryStore;
  readonly currentRoot: string;
  readonly files: readonly MemoryFile[];
  readonly fileTree: readonly MemoryTreeNode[];
  readonly selectedFilePath: string | null;
  readonly fileContent?: MemoryFileContent;
  readonly dreamingHistory?: DreamingHistory;
  readonly settings: MemorySettings;
  readonly providers: readonly ProviderRuntime[];
  readonly modelsByProvider: Readonly<Partial<Record<Provider, readonly ProviderModel[]>>>;
  readonly loadingStores: boolean;
  readonly loadingFiles: boolean;
  readonly loadingFileContent: boolean;
  readonly loadingModels: boolean;
  readonly savingSettings: boolean;
  readonly runningDreaming: boolean;
  readonly lastQueuedStores?: number;
  readonly error?: string;
}

/** Manages read-only browsing of local memory stores, directory trees, file contents, dreaming run history, and dreaming schedule/model settings. */
export interface IMemoryService extends BrandedService {
  readonly model: IMemoryModel;
  /** Loads stores, dreaming settings, and installed providers; selects the first store when none is active. */
  load(): Promise<void>;
  /** Reloads stores, active store files, dreaming runs, and active file content. */
  refresh(): Promise<void>;
  /** Selects a memory store and loads its files and dreaming history. */
  selectStore(ownerKind: MemoryOwnerKind, ownerId: string): Promise<void>;
  /** Selects a file inside the active memory store and loads its read-only content. */
  selectFile(path: string): Promise<void>;
  /** Loads available models for the selected dreaming provider. */
  loadProviderModels(provider: Provider): Promise<void>;
  /** Persists updated dreaming settings to the daemon. */
  saveSettings(settings: MemorySettings): Promise<boolean>;
  /** Triggers manual dreaming for the active store (or all stores when allStores is true). */
  runDreaming(allStores?: boolean): Promise<number>;
}

export const IMemoryService = createServiceId<IMemoryService>()('memoryService');
