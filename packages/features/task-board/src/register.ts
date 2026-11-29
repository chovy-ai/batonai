import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { StartTaskBoardJob } from './task-board/impl/start-task-board-job';
import { TaskBoardService } from './task-board/impl/task-board-service';
import { ITaskBoardService } from './task-board/task-board.interface';

type RequiredServices =
  | 'sessionBaseService'
  | 'instantiation'
  | 'taskBoardDataService'
  | 'taskBoardPresentationDataService'
  | 'agentDataService'
  | 'fileDataService'
  | 'hostFileService'
  | 'daemonStreamService';
type FeatureServices = (typeof taskBoardServiceIds)[number]['name'];
type FeatureRegistration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | FeatureServices, FeatureServices>
>;

export const configureTaskBoardFeature: FeatureRegistration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry
      // new:service:register
      .register(ITaskBoardService, TaskBoardService),
);

export const taskBoardServiceIds = [
  ITaskBoardService,
  // new:service:ids
] as const;

export const taskBoardJobs: readonly JobContribution[] = [
  [LifecyclePhase.Ready, StartTaskBoardJob],
];
