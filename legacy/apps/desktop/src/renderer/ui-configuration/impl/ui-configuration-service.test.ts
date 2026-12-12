import { requireNonNil } from '@batonai/bedrock/assert';
import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { autorun, observable, runInAction } from 'mobx';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { UIConfiguration } from '../ui-configuration.interface';
import { UiConfigurationService } from './ui-configuration-service';

const Empty = () => null;
const services = new InstantiationService(new ServiceRegistry());
afterAll(() => services.dispose());
const configuration: UIConfiguration = {
  defaultPageId: 'settings',
  pages: [
    {
      id: 'settings',
      path: '/settings',
      title: '设置',
      icon: Empty,
      component: Empty,
      navigation: { area: 'footer', order: 10 },
    },
    {
      id: 'conversations',
      path: '/conversations',
      title: '对话',
      icon: Empty,
      component: Empty,
      navigation: { area: 'primary', order: 10 },
    },
    {
      id: 'conversation',
      path: '/conversations/:conversationId',
      title: '对话详情',
      icon: Empty,
      component: Empty,
      ownerPageId: 'conversations',
    },
  ],
};

function start(storage = new Map<string, string>(), config = configuration) {
  const service = new UiConfigurationService(
    config,
    () => ({
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    }),
    services,
  );
  service.initialize();
  service.restoreTabs();
  return service;
}

function active(service: UiConfigurationService) {
  const tabId = requireNonNil(service.model.activeTabId);
  const router = requireNonNil(service.getRouter(tabId));
  const tab = requireNonNil(service.model.tabs.find((tab) => tab.id === tabId));
  return { tab, router };
}

describe('UiConfigurationService', () => {
  it('opens registered routes in separate tabs, reuses object tabs and disposes closed routers', () => {
    const service = start();
    try {
      expect(active(service).tab.pageId).toBe('settings');
      service.openPage('conversation', { conversationId: 'first ID' });
      const first = active(service);
      expect(first.router.state.matches.at(-1)?.params.conversationId).toBe('first ID');
      expect(first.tab.ownerPageId).toBe('conversations');

      service.openPath('/conversations/second');
      const second = active(service);
      expect(second.router).not.toBe(first.router);
      service.openPath('/conversations/first%20ID');
      expect(active(service).router).toBe(first.router);
      expect(service.model.tabs).toHaveLength(3);

      service.closeTab(first.tab.id);
      expect(active(service).tab.pageId).toBe('settings');
      expect(service.getRouter(first.tab.id)).toBeUndefined();
      service.closeOtherTabs(second.tab.id);
      service.closeTab(second.tab.id);
      expect(service.model.tabs.map(({ id }) => id)).toEqual([second.tab.id]);
    } finally {
      service.dispose();
    }
  });

  it('keeps each tab history independent and restores the cursor and forward history', () => {
    const storage = new Map<string, string>();
    const service = start(storage);
    try {
      service.navigate('/conversations');
      service.navigate('/conversations/first');
      service.goBack();
      expect(active(service).tab.pageId).toBe('conversations');
      expect(active(service).tab.canGoForward).toBe(true);
      service.openPath('/conversations/second');
      expect(active(service).tab.canGoBack).toBe(false);
      service.selectTab(service.model.tabs[0]?.id ?? '');
    } finally {
      service.dispose();
    }

    const restored = start(storage);
    try {
      expect(restored.model.tabs).toHaveLength(2);
      expect(active(restored).tab.pageId).toBe('conversations');
      restored.goForward();
      expect(active(restored).router.state.location.pathname).toBe('/conversations/first');
      restored.goBack();
      restored.navigate('/conversations/third');
      expect(active(restored).tab.canGoForward).toBe(false);
      restored.goBack();
      restored.goBack();
      expect(active(restored).tab.pageId).toBe('settings');
      expect(active(restored).tab.canGoBack).toBe(false);
    } finally {
      restored.dispose();
    }
  });

  it('repairs saved histories and ignores unknown and external navigation targets', () => {
    const storage = new Map([
      [
        'batonai.ui.tabs.v1',
        JSON.stringify({
          tabs: [
            { entries: ['/settings', '/removed', '/conversations'], index: 1 },
            { entries: ['//example.com', '/removed'], index: 0 },
          ],
          active: 1,
        }),
      ],
    ]);
    const service = start(storage);
    try {
      expect(service.model.tabs).toHaveLength(1);
      expect(active(service).tab.pageId).toBe('settings');
      expect(active(service).tab.canGoForward).toBe(true);
      service.openPath('/unregistered');
      service.openPath('//example.com/settings');
      expect(service.model.tabs).toHaveLength(1);
      service.goForward();
      expect(active(service).tab.pageId).toBe('conversations');
    } finally {
      service.dispose();
    }
  });

  it('replaces a background draft in place, takes the conversation hold and restores only saved pages', () => {
    const trace: string[] = [];
    const storage = new Map<string, string>();
    const config: UIConfiguration = {
      ...configuration,
      createTab: () => ({ pageId: 'draft', params: { draftKey: 'new:first' } }),
      pages: [
        ...configuration.pages.map((page) =>
          page.id === 'conversation'
            ? {
                ...page,
                retain: () => {
                  trace.push('hold conversation');
                  return {
                    dispose: () => {
                      trace.push('release conversation');
                    },
                  };
                },
              }
            : page,
        ),
        {
          id: 'draft',
          path: '/conversations/new/:draftKey',
          title: '新对话',
          icon: Empty,
          component: Empty,
          transient: true,
          ownerPageId: 'conversations',
          retain: () => ({
            dispose: () => {
              trace.push('discard draft');
            },
          }),
        },
      ],
    };
    const service = start(storage, config);
    try {
      const settings = active(service).tab.id;
      service.openNewTab();
      const draft = active(service).tab;
      expect(draft.params.draftKey).toBe('new:first');
      expect(storage.get('batonai.ui.tabs.v1')).not.toContain('/conversations/new/');

      service.selectTab(settings);
      service.replacePage(draft.id, 'conversation', { conversationId: 'created' });
      expect(active(service).tab.id).toBe(settings);
      expect(trace).toEqual(['hold conversation', 'discard draft']);
      expect(service.model.tabs).toContainEqual(
        expect.objectContaining({
          id: draft.id,
          params: { conversationId: 'created' },
          canGoBack: false,
        }),
      );
      const restored = start(storage, config);
      try {
        expect(restored.model.tabs.map(({ pageId }) => pageId)).toEqual([
          'settings',
          'conversation',
        ]);
      } finally {
        restored.dispose();
      }
      service.closeTab(draft.id);
      expect(trace.slice(-1)).toEqual(['release conversation']);
    } finally {
      service.dispose();
    }
  });

  it('fails configuration initialization when the same route pattern is registered twice', () => {
    const detail = requireNonNil(configuration.pages.at(-1));
    const service = new UiConfigurationService(
      {
        ...configuration,
        pages: [...configuration.pages, { ...detail, id: 'duplicate', path: '/conversations/:id' }],
      },
      () => undefined,
      services,
    );
    try {
      expect(() => service.initialize()).toThrow('duplicate UI route');
    } finally {
      service.dispose();
    }
  });

  it('keeps drafts when leaving the route and remaps their history without closing duplicate conversation tabs', () => {
    const storage = new Map<string, string>();
    const released: string[] = [];
    const service = start(storage, {
      ...configuration,
      pages: [
        ...configuration.pages,
        {
          id: 'draft',
          path: '/conversations/new/:draftKey',
          title: '新对话',
          icon: Empty,
          component: Empty,
          transient: true,
          ownerPageId: 'conversations',
          retainForTab: ({ draftKey }) => ({
            dispose: () => {
              if (draftKey) {
                released.push(draftKey);
              }
            },
          }),
        },
      ],
    });
    try {
      service.navigatePage('draft', { draftKey: 'new:first' });
      const draft = active(service).tab.id;
      service.navigatePage('conversations');
      service.goBack();
      expect(active(service).tab.params.draftKey).toBe('new:first');
      service.goForward();
      service.openPage('conversation', { conversationId: 'created' });
      const existing = active(service).tab.id;
      service.remapPage(
        draft,
        { pageId: 'draft', params: { draftKey: 'new:first' } },
        { pageId: 'conversation', params: { conversationId: 'created' } },
      );
      expect(active(service).tab.id).toBe(existing);
      expect(released).toEqual([]);
      service.selectTab(draft);
      service.goBack();
      expect(active(service).tab.params.conversationId).toBe('created');
      expect(storage.get('batonai.ui.tabs.v1')).not.toContain('/conversations/new/');
      service.closeTab(draft);
      expect(released).toEqual(['new:first']);
      expect(active(service).tab.id).toBe(existing);
    } finally {
      service.dispose();
    }
  });
});

it('resolves a tab icon from route params and observes changes with a static fallback', () => {
  const Avatar = () => null;
  const hasAvatar = observable.box(false);
  const seen = vi.fn();
  const resolveIcon = vi.fn(() => (hasAvatar.get() ? Avatar : undefined));
  const config = {
    ...configuration,
    pages: configuration.pages.map((page) =>
      page.id === 'conversation' ? { ...page, resolveIcon } : page,
    ),
  };
  const service = start(undefined, config);
  try {
    service.openPath('/conversations/first');
    const stop = autorun(() => seen(active(service).tab.icon));
    try {
      expect(resolveIcon).toHaveBeenCalledWith({ conversationId: 'first' }, services);
      expect(seen).toHaveBeenLastCalledWith(Empty);
      runInAction(() => hasAvatar.set(true));
      expect(seen).toHaveBeenLastCalledWith(Avatar);
      runInAction(() => hasAvatar.set(false));
      expect(seen).toHaveBeenLastCalledWith(Empty);
    } finally {
      stop();
    }
  } finally {
    service.dispose();
  }
});

it('restores the current draft step, confirms closing it, and clears completed step history', () => {
  const onCloseTab = vi.fn();
  const storage = new Map<string, string>();
  const config: UIConfiguration = {
    ...configuration,
    pages: [
      ...configuration.pages,
      {
        id: 'draft',
        path: '/draft/:key/:step',
        title: '创建智能体',
        ownerPageId: 'conversations',
        component: Empty,
        icon: Empty,
        restoreParams: (params) => ({ ...params, step: '1' }),
        confirmClose: () => ({ description: '放弃后将删除草稿。' }),
        onCloseTab,
      },
    ],
  };
  const service = start(storage, config);
  service.openPage('draft', { key: 'test', step: '2' });
  service.dispose();

  const restored = start(storage, config);
  try {
    const { tab, router } = active(restored);
    expect(tab.params.step).toBe('1');
    restored.navigateTab(tab.id, 'draft', { key: 'test', step: '2' });
    expect(router.state.location.pathname).toBe('/draft/test/2');

    restored.closeTab(tab.id);
    expect(restored.model.leaveConfirmation).toBe('放弃后将删除草稿。');
    restored.resolveLeave(false);
    expect(active(restored).tab.id).toBe(tab.id);
    expect(onCloseTab).not.toHaveBeenCalled();

    restored.replacePage(tab.id, 'conversation', { conversationId: 'created' }, true);
    expect(active(restored).tab).toMatchObject({
      id: tab.id,
      pageId: 'conversation',
      canGoBack: false,
    });
    restored.goBack();
    expect(router.state.location.pathname).toBe('/conversations/created');
    expect(storage.get('batonai.ui.tabs.v1')).not.toContain('/draft/');

    restored.openPage('draft', { key: 'next', step: '1' });
    const next = active(restored).tab;
    restored.closeTab(next.id);
    restored.resolveLeave(true);
    expect(restored.getRouter(next.id)).toBeUndefined();
    expect(onCloseTab).toHaveBeenCalledWith(
      { key: 'next', step: '1' },
      expect.anything(),
      expect.anything(),
    );
  } finally {
    restored.dispose();
  }
});

it('switches to an existing tab on navigate and deduplicates persisted tabs on restore', () => {
  const storage = new Map([
    [
      'batonai.ui.tabs.v1',
      JSON.stringify({
        tabs: [
          { entries: ['/conversations/22'], index: 0 },
          { entries: ['/settings'], index: 0 },
          { entries: ['/conversations/hi', '/conversations/22'], index: 1 },
          { entries: ['/conversations/hi'], index: 0 },
        ],
        active: 2,
      }),
    ],
  ]);
  const service = start(storage);
  try {
    expect(
      service.model.tabs.map((tab) => service.getRouter(tab.id)?.state.location.pathname),
    ).toEqual(['/conversations/22', '/settings', '/conversations/hi']);
    expect(active(service).tab.params.conversationId).toBe('22');
    expect(active(service).tab.canGoBack).toBe(true);

    const hiTab = requireNonNil(service.model.tabs[2]);
    service.selectTab(hiTab.id);
    service.navigatePage('conversation', { conversationId: '22' });
    expect(active(service).tab.id).toBe(service.model.tabs[0]?.id);
    expect(service.model.tabs).toHaveLength(3);
    expect(service.getRouter(hiTab.id)?.state.location.pathname).toBe('/conversations/hi');

    service.navigateTab(hiTab.id, 'settings');
    expect(service.getRouter(hiTab.id)?.state.location.pathname).toBe('/conversations/hi');
    expect(active(service).tab.id).toBe(service.model.tabs[0]?.id);
  } finally {
    service.dispose();
  }
});
