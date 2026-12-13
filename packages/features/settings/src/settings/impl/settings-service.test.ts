import {
  type ComposerPreferences,
  DEFAULT_USER_PREFERENCES,
  type IConversationPresentationDataService,
  type IGithubAuthDataService,
  type IPreferencesDataService,
  type IProviderDataService,
  type IPullRequestPresentationDataService,
  type PullRequestLayoutPreferences,
  type UserPreferences,
} from '@batonai/data-service';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_COMPOSER_PREFERENCES } from '../settings.interface';
import { SettingsService } from './settings-service';

function createMocks() {
  let storedPrefs: UserPreferences = DEFAULT_USER_PREFERENCES;
  let storedComposer: ComposerPreferences = DEFAULT_COMPOSER_PREFERENCES;
  let storedPrLayout: PullRequestLayoutPreferences = {
    detailWidth: 520,
    fileTreeOpen: true,
    fileTreeWidth: 240,
    hideTestFiles: false,
    commentFilter: { showBots: true, showResolved: true },
    diffViewMode: 'unified',
    diffWrapLines: false,
  };

  const preferencesData: IPreferencesDataService = {
    _serviceBrand: undefined,
    readPreferences: vi.fn(() => storedPrefs),
    savePreferences: vi.fn((next) => {
      storedPrefs = next;
    }),
    resetPreferences: vi.fn(() => {
      storedPrefs = DEFAULT_USER_PREFERENCES;
      return storedPrefs;
    }),
  };

  const conversationPresentation = {
    _serviceBrand: undefined,
    readComposerPreferences: vi.fn(() => storedComposer),
    saveComposerPreferences: vi.fn((next: ComposerPreferences) => {
      storedComposer = next;
    }),
  } as unknown as IConversationPresentationDataService;

  const pullRequestPresentation = {
    _serviceBrand: undefined,
    readLayout: vi.fn(() => storedPrLayout),
    saveLayout: vi.fn((next: PullRequestLayoutPreferences) => {
      storedPrLayout = next;
    }),
  } as unknown as IPullRequestPresentationDataService;

  const providerData = {
    _serviceBrand: undefined,
    listProviders: vi.fn(async () => [
      { provider: 'codex' as const, available: true, version: '0.1.0', command: 'codex' },
    ]),
  } as unknown as IProviderDataService;

  const githubAuthData = {
    _serviceBrand: undefined,
    getStatus: vi.fn(async () => ({
      installed: true,
      ghVersion: '2.70.0',
      accounts: [],
    })),
  } as unknown as IGithubAuthDataService;

  const service = new SettingsService(
    preferencesData,
    conversationPresentation,
    pullRequestPresentation,
    providerData,
    githubAuthData,
  );

  return {
    service,
    preferencesData,
    conversationPresentation,
    pullRequestPresentation,
    providerData,
    getPrLayout: () => storedPrLayout,
  };
}

describe('SettingsService', () => {
  it('restores preferences on start and updates/resets cleanly', () => {
    const { service, preferencesData, conversationPresentation, getPrLayout } = createMocks();
    service.start();
    expect(preferencesData.readPreferences).toHaveBeenCalledTimes(1);
    expect(service.model.hasModifiedDefaults).toBe(false);

    service.updatePreferences({ chatWidth: 'wide', diffLayout: 'split', diffHideTestFiles: true });
    expect(service.model.preferences.chatWidth).toBe('wide');
    expect(service.model.hasModifiedDefaults).toBe(true);
    expect(getPrLayout().diffViewMode).toBe('split');
    expect(getPrLayout().hideTestFiles).toBe(true);

    service.updateComposerPreferences({ sendShortcut: 'enter' });
    expect(conversationPresentation.saveComposerPreferences).toHaveBeenCalledWith({
      sendShortcut: 'enter',
      runningAction: 'steer',
    });

    service.resetPreference('chatWidth');
    expect(service.model.preferences.chatWidth).toBe('comfortable');

    service.restoreDefaults();
    expect(service.model.preferences).toEqual(DEFAULT_USER_PREFERENCES);
    expect(service.model.composerPreferences).toEqual(DEFAULT_COMPOSER_PREFERENCES);
    expect(service.model.hasModifiedDefaults).toBe(false);
  });

  it('loads providers lazily when switching to providers section', async () => {
    const { service, providerData } = createMocks();
    service.open('providers');
    expect(service.model.open).toBe(true);
    expect(service.model.activeSection).toBe('providers');
    await vi.waitFor(() => {
      expect(service.model.providers).toHaveLength(1);
    });
    expect(providerData.listProviders).toHaveBeenCalledTimes(1);
  });
});
