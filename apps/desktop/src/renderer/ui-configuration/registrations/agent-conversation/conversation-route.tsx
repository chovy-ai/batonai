import { useService } from '@batonai/bedrock/di/react';
import { IAgentService } from '@batonai/feature-agent';
import { IAgentConversationService } from '@batonai/feature-agent-conversation';
import { ConversationPage } from '@batonai/feature-agent-conversation/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo } from 'react';
import { useNavigationType } from 'react-router';
import { IUiConfigurationService, type PageSlotProps } from '../../ui-configuration.interface';
import { useConversationChrome } from './conversation-chrome-context';
import { conversationRoutes } from './conversation-routes';
import { openConversationDraft } from './empty-draft-tab';

export const ConversationRoute = observer(function ConversationRoute({
  params,
  pageId,
  tabScope,
}: PageSlotProps) {
  const ui = useService(IUiConfigurationService);
  const service = useService(IAgentConversationService);
  const agentService = useService(IAgentService);
  const chrome = useConversationChrome();
  const navigationType = useNavigationType();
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
    if (chrome) {
      chrome.openNewConversationPicker({ mode: 'navigate', currentCwd: directory });
      return;
    }
    openConversationDraft(ui, service, directory, 'navigate');
  });
  const openList = usePersistCallback(() => {
    if (chrome && !chrome.sidebarOpen) {
      chrome.toggleSidebar();
    }
    ui.navigatePage(conversationRoutes.list);
  });
  return (
    <ConversationPage
      tabScope={tabScope}
      conversationId={params.conversationId}
      draftKey={landing ? service.landingDraftKey(tabScope) : params.draftKey}
      landing={landing}
      promoteDraft={navigationType === 'REPLACE'}
      listOpen={chrome?.sidebarOpen ?? true}
      defaultListWidth={chrome?.sidebarWidth}
      onListWidthChange={chrome?.setSidebarWidth}
      projectFilter={chrome?.projectFilter}
      skills={skills}
      sideConversationEntries
      onOpenConversation={open}
      onOpenConversationInTab={openInTab}
      onNewConversation={openDraft}
      onOpenList={openList}
    />
  );
});
