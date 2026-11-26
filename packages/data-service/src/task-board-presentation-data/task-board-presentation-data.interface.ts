import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export type TaskBoardOpenMode = 'peek' | 'full';

export interface TaskBoardPresentationPreferences {
  readonly openMode: TaskBoardOpenMode;
  readonly workPanelOpen: boolean;
  readonly collapsedStatuses: readonly string[];
  readonly lastReadAtByIssue: Readonly<Record<string, string>>;
}

/** Persists task-board UI preferences in the current desktop profile. Reads and writes are synchronous. */
export interface ITaskBoardPresentationDataService extends BrandedService {
  readPreferences(): TaskBoardPresentationPreferences;
  savePreferences(preferences: TaskBoardPresentationPreferences): void;
}

export const ITaskBoardPresentationDataService =
  createServiceId<ITaskBoardPresentationDataService>()('taskBoardPresentationDataService');
