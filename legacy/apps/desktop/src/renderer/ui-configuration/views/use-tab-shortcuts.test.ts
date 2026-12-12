import { describe, expect, it, vi } from 'vitest';
import type { IUiConfigurationService, UITab } from '../ui-configuration.interface';
import { dispatchTabShortcut, type ShortcutKeyEventLike } from './use-tab-shortcuts';

const Empty = () => null;

function makeTab(id: string): UITab {
  return {
    id,
    pageId: 'conversations',
    ownerPageId: 'conversations',
    params: {},
    title: id,
    icon: Empty,
    canGoBack: false,
    canGoForward: false,
  };
}

function makeEvent(overrides: Partial<ShortcutKeyEventLike> = {}): ShortcutKeyEventLike & {
  prevented: boolean;
} {
  const event = {
    key: '',
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
    repeat: false,
    isComposing: false,
    prevented: false,
    preventDefault() {
      event.prevented = true;
    },
    ...overrides,
  };
  return event;
}

function makeConfiguration() {
  const selectTab = vi.fn();
  const openNewTab = vi.fn(() => true);
  const closeTab = vi.fn();
  const goBack = vi.fn();
  const goForward = vi.fn();
  const configuration = {
    model: {
      navigation: [],
      leaveConfirmation: undefined,
      tabs: [makeTab('tab-1'), makeTab('tab-2'), makeTab('tab-3')],
      activeTabId: 'tab-1',
    },
    selectTab,
    openNewTab,
    closeTab,
    goBack,
    goForward,
  } as unknown as IUiConfigurationService;
  return { configuration, selectTab, openNewTab, closeTab, goBack, goForward };
}

describe('dispatchTabShortcut', () => {
  it('routes Cmd+N to onNewConversation while keeping Cmd+T on openNewTab', () => {
    const { configuration, openNewTab } = makeConfiguration();
    const onNewConversation = vi.fn();

    const cmdN = makeEvent({ key: 'n', metaKey: true });
    dispatchTabShortcut(cmdN, configuration, { dialogOpen: false, onNewConversation }, 'mac');
    expect(onNewConversation).toHaveBeenCalledOnce();
    expect(openNewTab).not.toHaveBeenCalled();
    expect(cmdN.prevented).toBe(true);

    const cmdT = makeEvent({ key: 't', metaKey: true });
    dispatchTabShortcut(cmdT, configuration, { dialogOpen: false, onNewConversation }, 'mac');
    expect(openNewTab).toHaveBeenCalledOnce();
    expect(onNewConversation).toHaveBeenCalledOnce();
    expect(cmdT.prevented).toBe(true);
  });

  it('blocks Cmd+1..9 and Cmd+N when a dialog such as the project picker is open', () => {
    const { configuration, selectTab, openNewTab } = makeConfiguration();
    const onNewConversation = vi.fn();

    const cmd1 = makeEvent({ key: '1', metaKey: true });
    dispatchTabShortcut(cmd1, configuration, { dialogOpen: true, onNewConversation }, 'mac');
    expect(selectTab).not.toHaveBeenCalled();
    expect(cmd1.prevented).toBe(false);

    const cmdN = makeEvent({ key: 'n', metaKey: true });
    dispatchTabShortcut(cmdN, configuration, { dialogOpen: true, onNewConversation }, 'mac');
    expect(onNewConversation).not.toHaveBeenCalled();
    expect(openNewTab).not.toHaveBeenCalled();
    expect(cmdN.prevented).toBe(false);
  });

  it('switches tabs on Cmd+2 when no dialog is open and ignores composing or repeat events', () => {
    const { configuration, selectTab } = makeConfiguration();

    const composing = makeEvent({ key: '2', metaKey: true, isComposing: true });
    dispatchTabShortcut(composing, configuration, { dialogOpen: false }, 'mac');
    expect(selectTab).not.toHaveBeenCalled();

    const repeated = makeEvent({ key: '2', metaKey: true, repeat: true });
    dispatchTabShortcut(repeated, configuration, { dialogOpen: false }, 'mac');
    expect(selectTab).not.toHaveBeenCalled();

    const cmd2 = makeEvent({ key: '2', metaKey: true });
    dispatchTabShortcut(cmd2, configuration, { dialogOpen: false }, 'mac');
    expect(selectTab).toHaveBeenCalledWith('tab-2');
    expect(cmd2.prevented).toBe(true);
  });
});
