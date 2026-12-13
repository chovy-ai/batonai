import {
  type ComposerPreferences,
  DEFAULT_USER_PREFERENCES,
  type GitHubAuthStatus,
  type ProviderRuntime,
  type UserPreferences,
} from '@batonai/data-service';
import { makeAutoObservable } from 'mobx';
import {
  DEFAULT_COMPOSER_PREFERENCES,
  type ISettingsModel,
  type SettingsSectionId,
} from '../settings.interface';

const PREFERENCE_KEYS = Object.keys(DEFAULT_USER_PREFERENCES) as (keyof UserPreferences)[];

export class SettingsModel implements ISettingsModel {
  open = false;
  activeSection: SettingsSectionId = 'general';
  preferences: UserPreferences = DEFAULT_USER_PREFERENCES;
  composerPreferences: ComposerPreferences = DEFAULT_COMPOSER_PREFERENCES;
  providers: readonly ProviderRuntime[] = [];
  providersLoading = false;
  providersError?: string = undefined;
  githubAuth?: GitHubAuthStatus = undefined;

  constructor() {
    makeAutoObservable(this);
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
