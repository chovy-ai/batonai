import {
  type AgentDefinition,
  type CloudProviderLoginSession,
  type CloudSandbox,
  type ComposerPreferences,
  DEFAULT_USER_PREFERENCES,
  type GitHubAuthStatus,
  type ListedSkill,
  type ProviderRuntime,
  type UserPreferences,
} from '@batonai/data-service';
import { makeAutoObservable, observable } from 'mobx';
import {
  DEFAULT_COMPOSER_PREFERENCES,
  type ISettingsModel,
  type SettingsSectionId,
} from '../contract/settings.interface';

const PREFERENCE_KEYS = Object.keys(DEFAULT_USER_PREFERENCES) as (keyof UserPreferences)[];

export class SettingsModel implements ISettingsModel {
  open = false;
  activeSection: SettingsSectionId = 'general';
  preferences: UserPreferences = DEFAULT_USER_PREFERENCES;
  composerPreferences: ComposerPreferences = DEFAULT_COMPOSER_PREFERENCES;
  providers: readonly ProviderRuntime[] = [];
  providersLoading = false;
  providersError?: string = undefined;
  cloudSandboxConfigured = false;
  sandbox?: CloudSandbox = undefined;
  providerLogin?: CloudProviderLoginSession = undefined;
  providerLoginLoading = false;
  providerLoginError?: string = undefined;
  agents: readonly AgentDefinition[] = [];
  archivedAgents: readonly AgentDefinition[] = [];
  skills: readonly ListedSkill[] = [];
  agentsLoading = false;
  agentsMutating = false;
  agentsError?: string = undefined;
  githubAuth?: GitHubAuthStatus = undefined;

  constructor() {
    makeAutoObservable(this, {
      preferences: observable.ref,
      composerPreferences: observable.ref,
      providers: observable.ref,
      sandbox: observable.ref,
      providerLogin: observable.ref,
      agents: observable.ref,
      archivedAgents: observable.ref,
      skills: observable.ref,
      githubAuth: observable.ref,
    });
  }

  get hasModifiedDefaults(): boolean {
    for (const key of PREFERENCE_KEYS) {
      if (this.preferences[key] !== DEFAULT_USER_PREFERENCES[key]) {
        return true;
      }
    }
    return (
      this.composerPreferences.sendShortcut !== DEFAULT_COMPOSER_PREFERENCES.sendShortcut ||
      this.composerPreferences.runningAction !== DEFAULT_COMPOSER_PREFERENCES.runningAction
    );
  }
}
