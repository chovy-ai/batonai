import type { IAgentConversationService } from '@batonai/feature-agent-conversation';
import type { IUiConfigurationService } from '../../ui-configuration.interface';
import { conversationRoutes } from './conversation-routes';

export interface ReusableDraftTab {
  readonly tabId: string;
  readonly pageId: typeof conversationRoutes.draft | typeof conversationRoutes.list;
  readonly draftKey: string;
}

export function isEmptyDraft(
  conversations: IAgentConversationService,
  draftKey: string | undefined,
): boolean {
  if (!draftKey) {
    return false;
  }
  const draft = conversations.draft(draftKey);
  if (!draft || draft.creating || draft.uncertain || draft.conversationId || draft.sidePending) {
    return false;
  }
  const composer = conversations.composer(draftKey);
  return (
    composer.text.trim() === '' &&
    composer.attachmentList.length === 0 &&
    composer.pathEntries.length === 0 &&
    composer.references.length === 0 &&
    !composer.quote
  );
}

/** Finds an existing untouched new-conversation tab (preferring the active tab) so empty drafts do not stack. */
export function findReusableEmptyDraftTab(
  ui: IUiConfigurationService,
  conversations: IAgentConversationService,
): ReusableDraftTab | undefined {
  const { tabs, activeTabId } = ui.model;
  const ordered = [
    ...tabs.filter((tab) => tab.id === activeTabId),
    ...tabs.filter((tab) => tab.id !== activeTabId),
  ];
  for (const tab of ordered) {
    if (tab.pageId === conversationRoutes.draft) {
      const draftKey = tab.params.draftKey;
      if (draftKey && isEmptyDraft(conversations, draftKey)) {
        return { tabId: tab.id, pageId: conversationRoutes.draft, draftKey };
      }
    } else if (tab.pageId === conversationRoutes.list) {
      const scope = ui.getTabScope(tab.id);
      const draftKey = scope ? conversations.landingDraftKey(scope) : undefined;
      if (draftKey && isEmptyDraft(conversations, draftKey)) {
        return { tabId: tab.id, pageId: conversationRoutes.list, draftKey };
      }
    }
  }
  return undefined;
}

/** Reuses an untouched empty draft tab (updating its directory, including back to unassigned) or opens a new draft. */
export function openConversationDraft(
  ui: IUiConfigurationService,
  conversations: IAgentConversationService,
  directory: string | undefined,
  mode: 'navigate' | 'new-tab' = 'navigate',
): string {
  const targetDirectory = directory ?? conversations.list.defaultDirectory;
  const reusable = findReusableEmptyDraftTab(ui, conversations);
  if (reusable) {
    if (targetDirectory !== undefined) {
      conversations.setDraftDirectory(reusable.draftKey, targetDirectory);
    }
    ui.selectTab(reusable.tabId);
    return reusable.draftKey;
  }
  const draftKey = conversations.createDraft(targetDirectory);
  if (mode === 'new-tab') {
    ui.openPage(conversationRoutes.draft, { draftKey });
  } else {
    ui.navigatePage(conversationRoutes.draft, { draftKey });
  }
  return draftKey;
}
