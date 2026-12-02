import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { BindNativeNavigationJob } from './jobs/bind-native-navigation-job';
import { InitComposerPreferencesJob } from './jobs/init-composer-preferences-job';
import { InitializeUiConfigurationJob } from './jobs/initialize-ui-configuration-job';
import { RestoreTabsJob } from './jobs/restore-tabs-job';

export const appStartupJobs = [
  [LifecyclePhase.Starting, InitializeUiConfigurationJob],
  [LifecyclePhase.Starting, InitComposerPreferencesJob],
  [LifecyclePhase.Ready, RestoreTabsJob],
  [LifecyclePhase.Ready, BindNativeNavigationJob],
] as const satisfies readonly JobContribution[];
