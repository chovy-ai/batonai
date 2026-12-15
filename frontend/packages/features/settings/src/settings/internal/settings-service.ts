import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable } from '@batonai/bedrock/dispose';
import type {
  AgentDefinition,
  AgentInput,
  ComposerPreferences,
  Provider,
  UserPreferences,
} from '@batonai/data-service';
import { runInAction } from 'mobx';
import type {
  ISettingsModel,
  ISettingsService,
  SettingsSectionId,
} from '../contract/settings.interface';
import { AgentSkillManager } from './agent-skill-manager';
import { PreferencesManager } from './preferences-manager';
import { ProviderDiagnosticsManager } from './provider-diagnostics-manager';
import { SettingsModel } from './settings-model';

export class SettingsService extends Disposable implements ISettingsService {
  static readonly deps = [IInstantiationService] as const;

  declare readonly _serviceBrand: undefined;
  private readonly state = new SettingsModel();
  private readonly preferences: PreferencesManager;
  private readonly providers: ProviderDiagnosticsManager;
  private readonly agentSkills: AgentSkillManager;
  private started = false;

  readonly onDidChangePreferences;
  readonly onDidChangeComposerPreferences;

  constructor(instantiation: IInstantiationService) {
    super();
    this.preferences = this._register(instantiation.createInstance(PreferencesManager, this.state));
    this.providers = this._register(
      instantiation.createInstance(ProviderDiagnosticsManager, this.state),
    );
    this.agentSkills = this._register(instantiation.createInstance(AgentSkillManager, this.state));
    this.onDidChangePreferences = this.preferences.onDidChangePreferences;
    this.onDidChangeComposerPreferences = this.preferences.onDidChangeComposerPreferences;
  }

  get model(): ISettingsModel {
    return this.state;
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.preferences.restore();
  }

  open(section?: SettingsSectionId): void {
    const targetSection = section ?? this.state.activeSection;
    runInAction(() => {
      this.state.open = true;
      this.state.activeSection = targetSection;
    });
    this.ensureSectionLoaded(targetSection);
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
    this.ensureSectionLoaded(section);
  }

  updatePreferences(patch: Partial<UserPreferences>): void {
    this.preferences.updatePreferences(patch);
  }

  resetPreference<K extends keyof UserPreferences>(key: K): void {
    this.preferences.resetPreference(key);
  }

  updateComposerPreferences(patch: Partial<ComposerPreferences>): void {
    this.preferences.updateComposerPreferences(patch);
  }

  resetComposerPreference<K extends keyof ComposerPreferences>(key: K): void {
    this.preferences.resetComposerPreference(key);
  }

  restoreDefaults(): void {
    this.preferences.restoreDefaults();
  }

  refreshProviders(): Promise<void> {
    return this.providers.refreshProviders();
  }

  startProviderLogin(provider: Provider): Promise<void> {
    return this.providers.startProviderLogin(provider);
  }

  submitProviderAuthCode(code: string): Promise<void> {
    return this.providers.submitProviderAuthCode(code);
  }

  cancelProviderLogin(): Promise<void> {
    return this.providers.cancelProviderLogin();
  }

  logoutProvider(provider: Provider): Promise<void> {
    return this.providers.logoutProvider(provider);
  }

  refreshAgents(): Promise<void> {
    return this.agentSkills.refreshAgents();
  }

  updateRouterInstructions(instructions: string): Promise<boolean> {
    return this.agentSkills.updateRouterInstructions(instructions);
  }

  createAgent(input: AgentInput): Promise<AgentDefinition | undefined> {
    return this.agentSkills.createAgent(input);
  }

  updateAgent(agentId: string, input: AgentInput): Promise<AgentDefinition | undefined> {
    return this.agentSkills.updateAgent(agentId, input);
  }

  archiveAgent(agentId: string): Promise<boolean> {
    return this.agentSkills.archiveAgent(agentId);
  }

  restoreAgent(agentId: string): Promise<boolean> {
    return this.agentSkills.restoreAgent(agentId);
  }

  setAgentSkills(agentId: string, skillIds: readonly string[]): Promise<boolean> {
    return this.agentSkills.setAgentSkills(agentId, skillIds);
  }

  setAgentSkillEnabled(agentId: string, skillId: string, enabled: boolean): Promise<boolean> {
    return this.agentSkills.setAgentSkillEnabled(agentId, skillId, enabled);
  }

  refreshGithubAuth(): Promise<void> {
    return this.providers.refreshGithubAuth();
  }

  private ensureSectionLoaded(section: SettingsSectionId): void {
    if (section === 'providers' && this.state.providers.length === 0) {
      void this.providers.refreshProviders();
    }
    if (section === 'agents' && this.state.agents.length === 0) {
      void this.agentSkills.refreshAgents();
    }
    if (section === 'about' && !this.state.githubAuth) {
      void this.providers.refreshGithubAuth();
    }
  }
}
