import { defineModule, type ServiceRegistry } from '@batonai/bedrock/di';
import { type JobContribution, LifecyclePhase } from '@batonai/infra';
import { SettingsService } from './settings/impl/settings-service';
import { SettingsStartupJob } from './settings/impl/settings-startup-job';
import { ISettingsService } from './settings/settings.interface';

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
