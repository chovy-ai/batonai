import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { ISettingsService } from './settings/contract/settings.interface';
import { SettingsService } from './settings/internal/settings-service';
import { SettingsStartupJob } from './settings/internal/settings-startup-job';

type RequiredServices =
  | 'preferencesDataService'
  | 'conversationPresentationDataService'
  | 'pullRequestPresentationDataService'
  | 'providerDataService'
  | 'githubAuthDataService'
  | 'agentDataService'
  | 'skillDataService';
type ProvidedServices = (typeof settingsServiceIds)[number]['name'];
type Registration = ReturnType<
  typeof defineModule<RequiredServices, RequiredServices | ProvidedServices, ProvidedServices>
>;

export const configureSettingsFeature: Registration = defineModule(
  (registry: ServiceRegistry<RequiredServices>) =>
    registry.register(ISettingsService, SettingsService),
);

export const settingsServiceIds = [ISettingsService] as const;

export const settingsJobs: readonly JobContribution[] = [
  [LifecyclePhase.Starting, SettingsStartupJob],
];
