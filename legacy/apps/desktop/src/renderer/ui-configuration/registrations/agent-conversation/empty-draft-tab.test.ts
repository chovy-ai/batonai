import type { IAgentConversationService } from '@batonai/feature-agent-conversation';
import { describe, expect, it, vi } from 'vitest';
import type { IUiConfigurationService, UITab, UITabScope } from '../../ui-configuration.interface';
import { conversationRoutes } from './conversation-routes';
import { findReusableEmptyDraftTab, isEmptyDraft, openConversationDraft } from './empty-draft-tab';

const Empty = () => null;

function makeTab(id: string, pageId: string, params: Record<string, string> = {}): UITab {
  return {
    id,
    pageId,
    ownerPageId: conversationRoutes.list,
    params,
    title: '新对话',
    icon: Empty,
    canGoBack: false,
    canGoForward: false,
  };
}

function makeConversations(
  drafts: Record<
    string,
    {
      text?: string;
      attachments?: number;
      creating?: boolean;
      conversationId?: string;
      quote?: string;
    }
  >,
  landingKeys = new Map<UITabScope, string>(),
): IAgentConversationService {
  return {
    draft(key: string) {
      const entry = drafts[key];
      if (!entry) {
        return undefined;
      }
      return {
        key,
        provider: 'claude',
        cwd: '/workspace',
        creating: Boolean(entry.creating),
        uncertain: false,
        sidePending: false,
        conversationId: entry.conversationId,
      };
    },
    landingDraftKey(scope: UITabScope) {
      return landingKeys.get(scope);
    },
    composer(key: string) {
      const entry = drafts[key];
      return {
        text: entry?.text ?? '',
        references: [],
        quote: entry?.quote,
        attachments: new Map(),
        paths: new Map(),
        attachmentList: Array.from({ length: entry?.attachments ?? 0 }),
        pathEntries: [],
        settings: {},
        dirty: {},
        savingPermission: false,
      };
    },
  } as unknown as IAgentConversationService;
}

function makeUi(
  tabs: readonly UITab[],
  activeTabId: string,
  scopes = new Map<string, UITabScope>(),
): IUiConfigurationService {
  return {
    model: {
      navigation: [],
      leaveConfirmation: undefined,
      tabs,
      activeTabId,
    },
    getTabScope: (tabId: string) => scopes.get(tabId),
  } as unknown as IUiConfigurationService;
}

describe('empty-draft-tab', () => {
  it('reuses an untouched draft or landing tab, preferring the active tab', () => {
    const landingScope: UITabScope = { persistenceKey: 'landing' };
    const conversations = makeConversations(
      {
        'draft-1': { text: '   ' },
        'draft-landing': { text: '' },
      },
      new Map([[landingScope, 'draft-landing']]),
    );
    const ui = makeUi(
      [
        makeTab('1', conversationRoutes.list),
        makeTab('2', conversationRoutes.draft, { draftKey: 'draft-1' }),
      ],
      '2',
      new Map([['1', landingScope]]),
    );

    expect(findReusableEmptyDraftTab(ui, conversations)).toEqual({
      tabId: '2',
      pageId: conversationRoutes.draft,
      draftKey: 'draft-1',
    });

    const uiLandingActive = makeUi(
      [
        makeTab('1', conversationRoutes.list),
        makeTab('2', conversationRoutes.detail, { conversationId: '22' }),
      ],
      '2',
      new Map([['1', landingScope]]),
    );
    expect(findReusableEmptyDraftTab(uiLandingActive, conversations)).toEqual({
      tabId: '1',
      pageId: conversationRoutes.list,
      draftKey: 'draft-landing',
    });
  });

  it('does not reuse drafts that have input, attachments, quotes, or active creation', () => {
    const conversations = makeConversations({
      'has-text': { text: '帮我查一下' },
      'has-file': { attachments: 1 },
      'has-quote': { quote: '引用内容' },
      creating: { creating: true },
      created: { conversationId: 'conv-1' },
    });

    for (const key of ['has-text', 'has-file', 'has-quote', 'creating', 'created']) {
      expect(isEmptyDraft(conversations, key)).toBe(false);
    }
    const ui = makeUi(
      [
        makeTab('1', conversationRoutes.draft, { draftKey: 'has-text' }),
        makeTab('2', conversationRoutes.draft, { draftKey: 'has-file' }),
      ],
      '1',
    );
    expect(findReusableEmptyDraftTab(ui, conversations)).toBeUndefined();
  });

  it('reuses an empty draft tab and resets its directory back to defaultDirectory for No project', () => {
    const setDraftDirectory = vi.fn();
    const selectTab = vi.fn();
    const createDraft = vi.fn(() => 'draft-created');
    const navigatePage = vi.fn();
    const openPage = vi.fn();

    const conversations = {
      ...makeConversations({ 'draft-a': { text: '' } }),
      list: { defaultDirectory: '/Users/dev/.batonai/unassigned' },
      setDraftDirectory,
      createDraft,
    } as unknown as IAgentConversationService;

    const ui = {
      ...makeUi([makeTab('tab-a', conversationRoutes.draft, { draftKey: 'draft-a' })], 'tab-a'),
      selectTab,
      navigatePage,
      openPage,
    } as unknown as IUiConfigurationService;

    // Picking a bound project updates the reused draft directory.
    expect(openConversationDraft(ui, conversations, '/Users/dev/proj-b', 'new-tab')).toBe(
      'draft-a',
    );
    expect(setDraftDirectory).toHaveBeenLastCalledWith('draft-a', '/Users/dev/proj-b');
    expect(selectTab).toHaveBeenLastCalledWith('tab-a');
    expect(createDraft).not.toHaveBeenCalled();

    // Picking No project (undefined) explicitly resets the reused draft back to defaultDirectory.
    expect(openConversationDraft(ui, conversations, undefined, 'navigate')).toBe('draft-a');
    expect(setDraftDirectory).toHaveBeenLastCalledWith('draft-a', '/Users/dev/.batonai/unassigned');
    expect(selectTab).toHaveBeenCalledTimes(2);
    expect(createDraft).not.toHaveBeenCalled();
  });

  it('creates a new draft and navigates or opens a new tab when no empty draft is reusable', () => {
    const createDraft = vi.fn(() => 'draft-new');
    const navigatePage = vi.fn();
    const openPage = vi.fn();
    const conversations = {
      ...makeConversations({ 'has-text': { text: 'already typing' } }),
      list: { defaultDirectory: '/Users/dev/.batonai/unassigned' },
      setDraftDirectory: vi.fn(),
      createDraft,
    } as unknown as IAgentConversationService;

    const ui = {
      ...makeUi([makeTab('tab-1', conversationRoutes.draft, { draftKey: 'has-text' })], 'tab-1'),
      selectTab: vi.fn(),
      navigatePage,
      openPage,
    } as unknown as IUiConfigurationService;

    expect(openConversationDraft(ui, conversations, '/Users/dev/proj-a', 'navigate')).toBe(
      'draft-new',
    );
    expect(createDraft).toHaveBeenLastCalledWith('/Users/dev/proj-a');
    expect(navigatePage).toHaveBeenCalledWith(conversationRoutes.draft, { draftKey: 'draft-new' });

    expect(openConversationDraft(ui, conversations, undefined, 'new-tab')).toBe('draft-new');
    expect(createDraft).toHaveBeenLastCalledWith('/Users/dev/.batonai/unassigned');
    expect(openPage).toHaveBeenCalledWith(conversationRoutes.draft, { draftKey: 'draft-new' });
  });
});
