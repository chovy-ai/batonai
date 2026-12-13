import { Disposable } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import {
  type ComposerPreferences,
  DEFAULT_USER_PREFERENCES,
  IConversationPresentationDataService,
  IGithubAuthDataService,
  IPreferencesDataService,
  IProviderDataService,
  IPullRequestPresentationDataService,
  type UserPreferences,
} from '@batonai/data-service';
import { applyUiPreferences, setTimestampFormat, themeManager } from '@batonai/ui';
import { runInAction } from 'mobx';
import {
  DEFAULT_COMPOSER_PREFERENCES,
  type ISettingsModel,
  type ISettingsService,
  type SettingsSectionId,
} from '../settings.interface';
import { SettingsModel } from './settings-model';

function getDocumentRoot(): HTMLElement | undefined {
  return typeof document === 'undefined' ? undefined : document.documentElement;
}

export class SettingsService extends Disposable implements ISettingsService {
  static readonly deps = [
    IPreferencesDataService,
    IConversationPresentationDataService,
    IPullRequestPresentationDataService,
    IProviderDataService,
    IGithubAuthDataService,
  ] as const;

  declare readonly _serviceBrand: undefined;
  private readonly state = new SettingsModel();
  private readonly preferencesChanged = this._register(new Emitter<[UserPreferences]>());
  private readonly composerPreferencesChanged = this._register(
    new Emitter<[ComposerPreferences]>(),
  );
  private started = false;

  readonly onDidChangePreferences = this.preferencesChanged.event;
  readonly onDidChangeComposerPreferences = this.composerPreferencesChanged.event;

  constructor(
    private readonly preferencesData: IPreferencesDataService,
    private readonly conversationPresentation: IConversationPresentationDataService,
    private readonly pullRequestPresentation: IPullRequestPresentationDataService,
    private readonly providerData: IProviderDataService,
    private readonly githubAuthData: IGithubAuthDataService,
  ) {
    super();
  }

  get model(): ISettingsModel {
    return this.state;
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    const preferences = this.readSafePreferences();
    const composerPreferences = this.readSafeComposerPreferences();
    runInAction(() => {
      this.state.preferences = preferences;
      this.state.composerPreferences = composerPreferences;
    });
    this.applyRuntimeEffects(preferences);
  }

  open(section?: SettingsSectionId): void {
    const targetSection = section ?? this.state.activeSection;
    runInAction(() => {
      this.state.open = true;
      this.state.activeSection = targetSection;
    });
    if (targetSection === 'providers' && this.state.providers.length === 0) {
      void this.refreshProviders();
    }
    if (targetSection === 'about' && !this.state.githubAuth) {
      void this.refreshGithubAuth();
    }
  }

  close(): void {
    runInAction(() => {
      this.state.open = false;
    });
  }

  toggle(section?: SettingsSectionId): void {
    if (this.state.open && (!section || section === this.state.activeSection)) {
      this.close();
      return;
    }
    this.open(section);
  }

  setActiveSection(section: SettingsSectionId): void {
    runInAction(() => {
      this.state.activeSection = section;
    });
    if (section === 'providers' && this.state.providers.length === 0) {
      void this.refreshProviders();
    }
    if (section === 'about' && !this.state.githubAuth) {
      void this.refreshGithubAuth();
    }
  }

  updatePreferences(patch: Partial<UserPreferences>): void {
    const next: UserPreferences = {
      ...this.state.preferences,
      ...patch,
    };
    this.preferencesData.savePreferences(next);
    runInAction(() => {
      this.state.preferences = next;
    });
    this.applyRuntimeEffects(next);
    this.syncPullRequestLayout(patch, next);
    this.preferencesChanged.fire(next);
  }

  resetPreference<K extends keyof UserPreferences>(key: K): void {
    this.updatePreferences({ [key]: DEFAULT_USER_PREFERENCES[key] } as Partial<UserPreferences>);
  }

  updateComposerPreferences(patch: Partial<ComposerPreferences>): void {
    const next: ComposerPreferences = {
      ...this.state.composerPreferences,
      ...patch,
    };
    this.conversationPresentation.saveComposerPreferences(next);
    runInAction(() => {
      this.state.composerPreferences = next;
    });
    this.composerPreferencesChanged.fire(next);
  }

  resetComposerPreference<K extends keyof ComposerPreferences>(key: K): void {
    this.updateComposerPreferences({
      [key]: DEFAULT_COMPOSER_PREFERENCES[key],
    } as Partial<ComposerPreferences>);
  }

  restoreDefaults(): void {
    const preferences = this.preferencesData.resetPreferences();
    this.conversationPresentation.saveComposerPreferences(DEFAULT_COMPOSER_PREFERENCES);
    themeManager.setMode('system');
    runInAction(() => {
      this.state.preferences = preferences;
      this.state.composerPreferences = DEFAULT_COMPOSER_PREFERENCES;
    });
    this.applyRuntimeEffects(preferences);
    this.syncPullRequestLayout(
      {
        diffLayout: preferences.diffLayout,
        diffHideTestFiles: preferences.diffHideTestFiles,
        wordWrap: preferences.wordWrap,
      },
      preferences,
    );
    this.preferencesChanged.fire(preferences);
    this.composerPreferencesChanged.fire(DEFAULT_COMPOSER_PREFERENCES);
  }

  async refreshProviders(): Promise<void> {
    runInAction(() => {
      this.state.providersLoading = true;
      this.state.providersError = undefined;
    });
    try {
      const providers = await this.providerData.listProviders();
      runInAction(() => {
        this.state.providers = providers;
        this.state.providersLoading = false;
      });
    } catch (error) {
      runInAction(() => {
        this.state.providersLoading = false;
        this.state.providersError = error instanceof Error ? error.message : String(error);
      });
    }
  }

  async refreshGithubAuth(): Promise<void> {
    try {
      const status = await this.githubAuthData.getStatus();
      runInAction(() => {
        this.state.githubAuth = status;
      });
    } catch {
      // Optional diagnostic status; keep previous snapshot when unavailable.
    }
  }

  private readSafePreferences(): UserPreferences {
    try {
      return this.preferencesData.readPreferences();
    } catch {
      return DEFAULT_USER_PREFERENCES;
    }
  }

  private readSafeComposerPreferences(): ComposerPreferences {
    try {
      return this.conversationPresentation.readComposerPreferences();
    } catch {
      return DEFAULT_COMPOSER_PREFERENCES;
    }
  }

  private applyRuntimeEffects(preferences: UserPreferences): void {
    setTimestampFormat(preferences.timestampFormat);
    applyUiPreferences(getDocumentRoot(), preferences);
  }

  private syncPullRequestLayout(
    patch: Partial<UserPreferences>,
    preferences: UserPreferences,
  ): void {
    if (
      patch.diffLayout === undefined &&
      patch.diffHideTestFiles === undefined &&
      patch.wordWrap === undefined
    ) {
      return;
    }
    try {
      const layout = this.pullRequestPresentation.readLayout();
      this.pullRequestPresentation.saveLayout({
        ...layout,
        diffViewMode: preferences.diffLayout,
        hideTestFiles: preferences.diffHideTestFiles,
        diffWrapLines: preferences.wordWrap,
      });
    } catch {
      // Ignore profile layout sync errors when storage is unavailable.
    }
  }
}
