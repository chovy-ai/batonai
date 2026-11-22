import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { BindNativeNavigationJob } from './jobs/bind-native-navigation-job';
import { InitializeUiConfigurationJob } from './jobs/initialize-ui-configuration-job';
import { RestoreTabsJob } from './jobs/restore-tabs-job';

export const appStartupJobs = [
  [LifecyclePhase.Starting, InitializeUiConfigurationJob],
  [LifecyclePhase.Ready, RestoreTabsJob],
  [LifecyclePhase.Ready, BindNativeNavigationJob],
] as const satisfies readonly JobContribution[];
