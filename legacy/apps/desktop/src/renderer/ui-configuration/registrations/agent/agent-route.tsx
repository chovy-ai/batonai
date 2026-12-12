import { useService } from '@batonai/bedrock/di/react';
import { IAgentService } from '@batonai/feature-agent';
import { AgentCreatePage, AgentDetailPage, AgentListPage } from '@batonai/feature-agent/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { IUiConfigurationService, type PageSlotProps } from '../../ui-configuration.interface';
import { agentRoutes, skillRoutes } from './agent-routes';

export const AgentRoute = observer(function AgentRoute({
  pageId,
  params,
  tabScope,
}: PageSlotProps) {
  const ui = useService(IUiConfigurationService);
  const service = useService(IAgentService);
  const { key, agentId } = params;
  const findTab = usePersistCallback(() =>
    ui.model.tabs.find(({ id }) => ui.getTabScope(id) === tabScope),
  );
  const create = usePersistCallback((source?: string) => {
    const draftKey = service.createDraft(source ? { agentId: source } : undefined);
    ui.openPage(agentRoutes.draft, { key: draftKey, step: source ? '2' : '1' });
  });
  const createBlank = usePersistCallback(() => create());
  const list = usePersistCallback(() => ui.navigatePage(agentRoutes.list));
  const open = usePersistCallback((id: string) => ui.openPage(agentRoutes.detail, { agentId: id }));
  const startChat = usePersistCallback(() => {
    if (agentId) {
      ui.openPage(agentRoutes.newChat, { agentId });
    }
  });
  const openChat = usePersistCallback((sessionId: string) => {
    if (agentId) {
      ui.openPage(agentRoutes.chat, { agentId, sessionId });
    }
  });
  const openSkill = usePersistCallback((skillId: string) =>
    ui.openPage(skillRoutes.detail, { skillId }),
  );
  const step = usePersistCallback((target: 1 | 2 | 3) => {
    const tab = findTab();
    if (tab && key) {
      ui.navigateTab(tab.id, agentRoutes.draft, { key, step: String(target) });
    }
  });
  const cancel = usePersistCallback(() => {
    const tab = findTab();
    if (key && service.draft(key) && !service.draft(key)?.creating) {
      try {
        service.discardDraft(key);
      } catch {
        // The draft manager publishes the storage error.
      }
    }
    if (tab) {
      if (ui.model.tabs.length === 1) {
        ui.replacePage(tab.id, agentRoutes.list);
        return;
      }
      ui.closeTab(tab.id);
    }
  });
  const finish = usePersistCallback((id: string) => {
    const tab = findTab();
    if (!tab || !key) {
      return;
    }
    ui.replacePage(tab.id, agentRoutes.detail, { agentId: id }, true);
    service.discardDraft(key);
  });
  const finishToList = usePersistCallback(() => {
    list();
    cancel();
  });

  if (pageId === agentRoutes.draft && key) {
    return (
      <AgentCreatePage
        key={key}
        draftKey={key}
        onStep={step}
        onCancel={cancel}
        onOpenAgent={finish}
        onOpenList={finishToList}
      />
    );
  }
  if (pageId === agentRoutes.detail && agentId) {
    return (
      <AgentDetailPage
        key={agentId}
        agentId={agentId}
        onOpenList={list}
        onDuplicate={create}
        onOpenSkill={openSkill}
        onStartConversation={startChat}
        onOpenChat={openChat}
      />
    );
  }
  return <AgentListPage onCreate={createBlank} onOpen={open} onDuplicate={create} />;
});
