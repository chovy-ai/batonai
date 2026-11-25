import type { SideTab } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';

export const PREVIEW_PLACEHOLDER_KEY = '__preview__';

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
    return '旁支';
  }
  if (tab.kind === 'side') {
    return `旁支 · ${conversationTitle(title)}`;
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
      return '文件';
    }
    const location = tab.path === '.' ? tab.root : tab.path;
    return location.split('/').filter(Boolean).at(-1) ?? location;
  }
  return '';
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
  previewSelected,
  activePreviewKey,
  layoutActive,
  itemValues,
}: {
  previewSelected: boolean;
  activePreviewKey?: string;
  layoutActive?: string;
  itemValues: readonly string[];
}): string {
  if (previewSelected) {
    return activePreviewKey ?? PREVIEW_PLACEHOLDER_KEY;
  }
  if (layoutActive === 'resources') {
    return 'changes';
  }
  return layoutActive && itemValues.includes(layoutActive) ? layoutActive : 'changes';
}
