import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { Event } from '@batonai/bedrock/event';
import {
  AGENT_ROUTER_ID,
  type AgentDefinition,
  type AgentInput,
  type AgentProvider,
  type ChatWidthPreference,
  type CloudProviderLoginSession,
  type CloudSandbox,
  type ComposerPreferences,
  DEFAULT_USER_PREFERENCES,
  type DiffColorSchemePreference,
  type DiffLayoutPreference,
  type GitHubAuthStatus,
  type HtmlPreviewWidthPreference,
  type ListedSkill,
  type Provider,
  type ProviderRuntime,
  type SidebarConversationSortOrder,
  type SidebarProjectSortOrder,
  type SideThreadOpenTarget,
  type TimestampFormat,
  type ToolCallVisibilityPreference,
  type UserPreferences,
} from '@batonai/data-service';

export {
  AGENT_ROUTER_ID,
  type AgentDefinition,
  type AgentInput,
  type AgentProvider,
  type ChatWidthPreference,
  type CloudProviderLoginSession,
  type CloudSandbox,
  type ComposerPreferences,
  DEFAULT_USER_PREFERENCES,
  type DiffColorSchemePreference,
  type DiffLayoutPreference,
  type GitHubAuthStatus,
  type HtmlPreviewWidthPreference,
  type ListedSkill,
  type Provider,
  type ProviderRuntime,
  type SidebarConversationSortOrder,
  type SidebarProjectSortOrder,
  type SideThreadOpenTarget,
  type TimestampFormat,
  type ToolCallVisibilityPreference,
  type UserPreferences,
};

export type SettingsSectionId =
  | 'general'
  | 'appearance'
  | 'chat'
  | 'diffs'
  | 'keybindings'
  | 'agents'
  | 'providers'
  | 'about';

export const DEFAULT_COMPOSER_PREFERENCES: ComposerPreferences = {
  sendShortcut: 'modifier_enter',
  runningAction: 'steer',
};

export interface ISettingsModel {
  readonly open: boolean;
  readonly activeSection: SettingsSectionId;
  readonly preferences: UserPreferences;
  readonly composerPreferences: ComposerPreferences;
  readonly providers: readonly ProviderRuntime[];
  readonly providersLoading: boolean;
  readonly providersError?: string;
  readonly cloudSandboxConfigured: boolean;
  readonly sandbox?: CloudSandbox;
  readonly providerLogin?: CloudProviderLoginSession;
  readonly providerLoginLoading: boolean;
  readonly providerLoginError?: string;
  readonly agents: readonly AgentDefinition[];
  readonly archivedAgents: readonly AgentDefinition[];
  readonly skills: readonly ListedSkill[];
  readonly agentsLoading: boolean;
  readonly agentsMutating: boolean;
  readonly agentsError?: string;
  readonly githubAuth?: GitHubAuthStatus;
  readonly hasModifiedDefaults: boolean;
}

/**
 * Manages the desktop settings modal state, local user preferences, composer preferences,
 * and read-only provider/environment diagnostics. Preferences persist synchronously via
 * data-service and immediately apply DOM appearance and time formatting updates.
 */
export interface ISettingsService extends BrandedService {
  readonly model: ISettingsModel;
  readonly onDidChangePreferences: Event<[UserPreferences]>;
  readonly onDidChangeComposerPreferences: Event<[ComposerPreferences]>;
  start(): void;
  open(section?: SettingsSectionId): void;
  close(): void;
  toggle(section?: SettingsSectionId): void;
  setActiveSection(section: SettingsSectionId): void;
  updatePreferences(patch: Partial<UserPreferences>): void;
  resetPreference<K extends keyof UserPreferences>(key: K): void;
  updateComposerPreferences(patch: Partial<ComposerPreferences>): void;
  resetComposerPreference<K extends keyof ComposerPreferences>(key: K): void;
  restoreDefaults(): void;
  refreshProviders(): Promise<void>;
  startProviderLogin(provider: Provider): Promise<void>;
  submitProviderAuthCode(code: string): Promise<void>;
  cancelProviderLogin(): Promise<void>;
  logoutProvider(provider: Provider): Promise<void>;
  refreshAgents(): Promise<void>;
  updateRouterInstructions(instructions: string): Promise<boolean>;
  createAgent(input: AgentInput): Promise<AgentDefinition | undefined>;
  updateAgent(agentId: string, input: AgentInput): Promise<AgentDefinition | undefined>;
  archiveAgent(agentId: string): Promise<boolean>;
  restoreAgent(agentId: string): Promise<boolean>;
  setAgentSkills(agentId: string, skillIds: readonly string[]): Promise<boolean>;
  setAgentSkillEnabled(agentId: string, skillId: string, enabled: boolean): Promise<boolean>;
  refreshGithubAuth(): Promise<void>;
}

export const ISettingsService = createServiceId<ISettingsService>()('settingsService');
