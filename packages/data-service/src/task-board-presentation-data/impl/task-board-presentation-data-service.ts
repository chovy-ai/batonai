import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService } from '@batonai/infra';
import { z } from 'zod';
import type {
  ITaskBoardPresentationDataService,
  TaskBoardPresentationPreferences,
} from '../task-board-presentation-data.interface';

const STORAGE_KEY = 'task-board-presentation:v1';

const defaultPreferences: TaskBoardPresentationPreferences = {
  openMode: 'peek',
  workPanelOpen: true,
  collapsedStatuses: [],
  lastReadAtByIssue: {},
};

const preferencesSchema = z.object({
  openMode: z.enum(['peek', 'full']).default('peek'),
  workPanelOpen: z.boolean().default(true),
  collapsedStatuses: z.array(z.string()).default([]),
  lastReadAtByIssue: z.record(z.string(), z.string()).default({}),
});

export class TaskBoardPresentationDataService
  extends Disposable
  implements ITaskBoardPresentationDataService
{
  static readonly deps = [IAppStorageService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly storage: IAppStorageService) {
    super();
  }

  readPreferences(): TaskBoardPresentationPreferences {
    const raw = this.storage.read(STORAGE_KEY);
    if (raw === null) {
      return { ...defaultPreferences };
    }
    try {
      return preferencesSchema.parse(JSON.parse(raw));
    } catch {
      return { ...defaultPreferences };
    }
  }

  savePreferences(preferences: TaskBoardPresentationPreferences): void {
    this.storage.write(STORAGE_KEY, JSON.stringify(preferences));
  }
}
