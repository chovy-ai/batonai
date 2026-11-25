import { useService } from '@batonai/bedrock/di/react';
import { IAgentService } from '@batonai/feature-agent';
import { IAgentConversationService } from '@batonai/feature-agent-conversation';
import { ConversationPage } from '@batonai/feature-agent-conversation/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo } from 'react';
import { IUiConfigurationService, type PageSlotProps } from '../../ui-configuration.interface';
import { useConversationChrome } from './conversation-chrome-context';
import { conversationRoutes } from './conversation-routes';

export const ConversationRoute = observer(function ConversationRoute({
  params,
  pageId,
  tabScope,
}: PageSlotProps) {
  const ui = useService(IUiConfigurationService);
  const service = useService(IAgentConversationService);
  const agentService = useService(IAgentService);
  const chrome = useConversationChrome();
  const landing = pageId === conversationRoutes.list;

  useEffect(() => {
    const hold = agentService.openList('skills');
    return () => hold.dispose();
  }, [agentService]);

  const skillCatalog = agentService.skills.catalog;
  const skills = useMemo(
    () =>
      skillCatalog.map(({ skill }) => ({
        id: skill.skillId,
        name: skill.name,
        description: skill.description,
      })),
    [skillCatalog],
  );

  const open = usePersistCallback((conversationId: string) =>
    ui.navigatePage(conversationRoutes.detail, { conversationId }),
  );
  const openInTab = usePersistCallback((conversationId: string) =>
    ui.openPage(conversationRoutes.detail, { conversationId }),
  );
  const openDraft = usePersistCallback((directory?: string) => {
    const draftKey = service.createDraft(directory);
    ui.navigatePage(conversationRoutes.draft, { draftKey });
  });
  const openList = usePersistCallback(() => ui.navigatePage(conversationRoutes.list));
  const discard = usePersistCallback(() => {
    if (landing) {
      service.renewLandingDraft(tabScope);
      return;
    }
    const { draftKey } = params;
    const tabId = ui.model.activeTabId;
    if (draftKey && tabId) {
      service.discardDraft(draftKey);
      ui.remapPage(
        tabId,
        { pageId: conversationRoutes.draft, params: { draftKey } },
        { pageId: conversationRoutes.list },
      );
    }
  });
  return (
    <ConversationPage
      tabScope={tabScope}
      conversationId={params.conversationId}
      draftKey={landing ? service.landingDraftKey(tabScope) : params.draftKey}
      landing={landing}
      listOpen={chrome?.sidebarOpen ?? true}
      defaultListWidth={chrome?.sidebarWidth}
      onListWidthChange={chrome?.setSidebarWidth}
      projectFilter={chrome?.projectFilter}
      skills={skills}
      onOpenConversation={open}
      onOpenConversationInTab={openInTab}
      onNewConversation={openDraft}
      onOpenList={openList}
      onDiscardDraft={discard}
    />
  );
});
