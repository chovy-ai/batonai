import type { SideTab } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { conversationMessages } from '../i18n';

export const PREVIEW_PLACEHOLDER_KEY = '__preview__';
export const PULL_REQUESTS_PLACEHOLDER_KEY = '__pull_requests__';

export type SidePlaceholderTab = 'preview' | 'pull_requests' | null;

export function isPreviewTab(tab: SideTab): boolean {
  return tab.kind === 'web' || tab.kind === 'file' || tab.kind === 'attachment';
}

export function isSecondarySideTab(
  tab: SideTab,
  activePreviewKey: string | undefined,
  sideConversationEntries: boolean,
  layoutActive: string | undefined,
): boolean {
  return !(
    tab.kind === 'changes' ||
    tab.kind === 'resources' ||
    (tab.kind === 'folder' && !tab.root) ||
    tab.key === activePreviewKey ||
    (tab.kind === 'sides' && !sideConversationEntries && layoutActive !== 'sides')
  );
}

export function secondaryTabLabel(tab: SideTab, title?: string): string {
  if (tab.kind === 'sides') {
    return conversationMessages.t('sideTabSides');
  }
  if (tab.kind === 'side') {
    return conversationMessages.t('sideTabSideWithTitle', { title: conversationTitle(title) });
  }
  if (tab.kind === 'file') {
    return tab.path.split('/').pop() ?? tab.path;
  }
  if (tab.kind === 'attachment') {
    return tab.name;
  }
  if (tab.kind === 'web') {
    return new URL(tab.url).hostname;
  }
  if (tab.kind === 'folder') {
    if (!tab.root) {
      return conversationMessages.t('sideTabFiles');
    }
    const location = tab.path === '.' ? tab.root : tab.path;
    return location.split('/').filter(Boolean).at(-1) ?? location;
  }
  return '';
}

export interface SidePrimaryTabs {
  readonly activePreviewTab: SideTab | undefined;
  readonly changesTab: Extract<SideTab, { kind: 'changes' }> | undefined;
  readonly workspaceTab: Extract<SideTab, { root: string }> | undefined;
}

export function findSidePrimaryTabs(
  tabs: readonly SideTab[],
  activeKey: string | undefined,
): SidePrimaryTabs {
  const previewTabs = tabs.filter(isPreviewTab);
  return {
    activePreviewTab: previewTabs.find((tab) => tab.key === activeKey) ?? previewTabs.at(-1),
    changesTab: tabs.find(
      (tab): tab is Extract<SideTab, { kind: 'changes' }> => tab.kind === 'changes',
    ),
    workspaceTab: tabs.find(
      (tab): tab is Extract<SideTab, { root: string }> => tab.kind === 'folder' && !tab.root,
    ),
  };
}

export function resolveSideSelection(
  key: string,
  tabs: readonly SideTab[],
  primary: SidePrimaryTabs,
): { placeholder: SidePlaceholderTab; tab?: SideTab } {
  if (key === PULL_REQUESTS_PLACEHOLDER_KEY) {
    return { placeholder: 'pull_requests' };
  }
  if (key === PREVIEW_PLACEHOLDER_KEY) {
    return primary.activePreviewTab
      ? { placeholder: null, tab: primary.activePreviewTab }
      : { placeholder: 'preview' };
  }
  return {
    placeholder: null,
    tab: resolveSideTabForKey(key, tabs, primary.changesTab, primary.workspaceTab),
  };
}

export function resolveSideTabForKey(
  key: string,
  tabs: readonly SideTab[],
  changesTab: SideTab | undefined,
  workspaceTab: SideTab | undefined,
): SideTab | undefined {
  if (key === 'changes') {
    return changesTab ?? { key: 'changes', kind: 'changes' };
  }
  if (key === 'workspace') {
    return workspaceTab ?? { key: 'workspace', kind: 'folder', root: '', path: '.' };
  }
  return tabs.find((entry) => entry.key === key);
}

export function resolveSideActiveKey({
  placeholderTab,
  activePreviewKey,
  layoutActive,
  itemValues,
}: {
  placeholderTab: SidePlaceholderTab;
  activePreviewKey?: string;
  layoutActive?: string;
  itemValues: readonly string[];
}): string {
  if (placeholderTab === 'pull_requests') {
    return PULL_REQUESTS_PLACEHOLDER_KEY;
  }
  if (placeholderTab === 'preview') {
    return activePreviewKey ?? PREVIEW_PLACEHOLDER_KEY;
  }
  if (layoutActive === 'resources') {
    return 'changes';
  }
  return layoutActive && itemValues.includes(layoutActive) ? layoutActive : 'changes';
}
