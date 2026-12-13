import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export type MemoryOwnerKind = 'user' | 'repository' | 'agent';

export interface MemoryStore {
  readonly ownerKind: MemoryOwnerKind;
  readonly ownerId: string;
  readonly root: string;
  readonly fileCount: number;
  readonly totalBytes: number;
  readonly pendingNotes: number;
  readonly pendingMarks: number;
  readonly lastDreamingAt?: string;
  readonly lastDreamingStatus: string;
  readonly lastDreamingError: string;
}

export interface MemoryFile {
  readonly path: string;
  readonly size: number;
  readonly updatedAt?: string;
}

export interface MemoryFileListing {
  readonly root: string;
  readonly files: readonly MemoryFile[];
}

export interface MemoryFileContent {
  readonly path: string;
  readonly content: string;
  readonly size: number;
  readonly updatedAt?: string;
  readonly binary: boolean;
}

export interface MemorySettings {
  readonly dreamingProvider: string;
  readonly dreamingModel: string;
  readonly dreamingReasoningEffort: string;
  readonly dreamingHour: number;
}

export interface DreamingRun {
  readonly id: string;
  readonly startedAt?: string;
  readonly endedAt?: string;
  readonly status: string;
  readonly notesProcessed: number;
  readonly marksProcessed: number;
  readonly sessionsExported: number;
  readonly provider: string;
  readonly model: string;
  readonly error: string;
}

export interface DreamingHistory {
  readonly lastCutoffAt?: string;
  readonly runs: readonly DreamingRun[];
}

export interface MemoryStoreTarget {
  readonly ownerKind?: MemoryOwnerKind;
  readonly ownerId?: string;
}

export class MemoryDataError extends Error {
  readonly kind = 'invalid-response';
  constructor(options?: ErrorOptions) {
    super('Invalid memory response', options);
  }
}

/** Reads local memory stores, files, dreaming runs and manages dreaming settings through daemon MemoryService RPCs. Invalid payloads reject with MemoryDataError, and request failures propagate unchanged. */
export interface IMemoryDataService extends BrandedService {
  listStores(signal?: AbortSignal): Promise<readonly MemoryStore[]>;
  listFiles(
    ownerKind: MemoryOwnerKind,
    ownerId: string,
    signal?: AbortSignal,
  ): Promise<MemoryFileListing>;
  readFile(
    ownerKind: MemoryOwnerKind,
    ownerId: string,
    path: string,
    signal?: AbortSignal,
  ): Promise<MemoryFileContent>;
  getSettings(signal?: AbortSignal): Promise<MemorySettings>;
  updateSettings(settings: MemorySettings): Promise<MemorySettings>;
  listDreamingRuns(
    ownerKind: MemoryOwnerKind,
    ownerId: string,
    signal?: AbortSignal,
  ): Promise<DreamingHistory>;
  runDreaming(target?: MemoryStoreTarget): Promise<number>;
}

export const IMemoryDataService = createServiceId<IMemoryDataService>()('memoryDataService');
