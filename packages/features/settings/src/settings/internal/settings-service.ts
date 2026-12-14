import { Disposable } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import {
  AGENT_ROUTER_ID,
  type AgentDefinition,
  type AgentInput,
  type ComposerPreferences,
  DEFAULT_USER_PREFERENCES,
  IAgentDataService,
  IConversationPresentationDataService,
  IGithubAuthDataService,
  IPreferencesDataService,
  IProviderDataService,
  IPullRequestPresentationDataService,
  ISkillDataService,
  type UserPreferences,
} from '@batonai/data-service';
import { applyUiPreferences, setTimestampFormat, themeManager } from '@batonai/ui';
import { runInAction } from 'mobx';
import {
  DEFAULT_COMPOSER_PREFERENCES,
  type ISettingsModel,
  type ISettingsService,
  type SettingsSectionId,
} from '../contract/settings.interface';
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
    IAgentDataService,
    ISkillDataService,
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
    private readonly agentData?: IAgentDataService,
    private readonly skillData?: ISkillDataService,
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
    if (targetSection === 'agents' && this.state.agents.length === 0) {
      void this.refreshAgents();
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
    if (section === 'agents' && this.state.agents.length === 0) {
      void this.refreshAgents();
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

  async refreshAgents(): Promise<void> {
    if (!this.agentData) {
      return;
    }
    runInAction(() => {
      this.state.agentsLoading = true;
      this.state.agentsError = undefined;
    });
    try {
      const [active, archived, skills] = await Promise.all([
        this.agentData.listAgents(false),
        this.agentData.listAgents(true),
        this.skillData ? this.skillData.listSkills() : Promise.resolve([]),
      ]);
      const sortedActive = [...active].sort((a, b) => {
        if (a.agentId === AGENT_ROUTER_ID && b.agentId !== AGENT_ROUTER_ID) {
          return -1;
        }
        if (b.agentId === AGENT_ROUTER_ID && a.agentId !== AGENT_ROUTER_ID) {
          return 1;
        }
        return a.name.localeCompare(b.name);
      });
      runInAction(() => {
        this.state.agents = sortedActive;
        this.state.archivedAgents = archived;
        this.state.skills = skills;
        this.state.agentsLoading = false;
      });
    } catch (error) {
      runInAction(() => {
        this.state.agentsLoading = false;
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
    }
  }

  async updateRouterInstructions(instructions: string): Promise<boolean> {
    const updated = await this.updateAgent(AGENT_ROUTER_ID, { instructions });
    return Boolean(updated);
  }

  async createAgent(input: AgentInput): Promise<AgentDefinition | undefined> {
    if (!this.agentData) {
      return undefined;
    }
    runInAction(() => {
      this.state.agentsMutating = true;
      this.state.agentsError = undefined;
    });
    try {
      const created = await this.agentData.createAgent(input);
      await this.refreshAgents();
      return created;
    } catch (error) {
      runInAction(() => {
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
      return undefined;
    } finally {
      runInAction(() => {
        this.state.agentsMutating = false;
      });
    }
  }

  async updateAgent(agentId: string, input: AgentInput): Promise<AgentDefinition | undefined> {
    if (!this.agentData) {
      return undefined;
    }
    runInAction(() => {
      this.state.agentsMutating = true;
      this.state.agentsError = undefined;
    });
    try {
      const updated = await this.agentData.updateAgent(agentId, input);
      await this.refreshAgents();
      return updated;
    } catch (error) {
      runInAction(() => {
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
      return undefined;
    } finally {
      runInAction(() => {
        this.state.agentsMutating = false;
      });
    }
  }

  async archiveAgent(agentId: string): Promise<boolean> {
    if (!this.agentData) {
      return false;
    }
    runInAction(() => {
      this.state.agentsMutating = true;
      this.state.agentsError = undefined;
    });
    try {
      await this.agentData.archiveAgent(agentId);
      await this.refreshAgents();
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.state.agentsMutating = false;
      });
    }
  }

  async restoreAgent(agentId: string): Promise<boolean> {
    if (!this.agentData) {
      return false;
    }
    runInAction(() => {
      this.state.agentsMutating = true;
      this.state.agentsError = undefined;
    });
    try {
      await this.agentData.restoreAgent(agentId);
      await this.refreshAgents();
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.state.agentsMutating = false;
      });
    }
  }

  async setAgentSkills(agentId: string, skillIds: readonly string[]): Promise<boolean> {
    if (!this.agentData) {
      return false;
    }
    runInAction(() => {
      this.state.agentsMutating = true;
      this.state.agentsError = undefined;
    });
    try {
      await this.agentData.setAgentSkills(agentId, skillIds);
      await this.refreshAgents();
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.state.agentsMutating = false;
      });
    }
  }

  async setAgentSkillEnabled(agentId: string, skillId: string, enabled: boolean): Promise<boolean> {
    if (!this.agentData) {
      return false;
    }
    runInAction(() => {
      this.state.agentsMutating = true;
      this.state.agentsError = undefined;
    });
    try {
      await this.agentData.setAgentSkillEnabled(agentId, skillId, enabled);
      await this.refreshAgents();
      return true;
    } catch (error) {
      runInAction(() => {
        this.state.agentsError = error instanceof Error ? error.message : String(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.state.agentsMutating = false;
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
