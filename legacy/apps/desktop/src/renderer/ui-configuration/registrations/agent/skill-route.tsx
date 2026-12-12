import { useService } from '@batonai/bedrock/di/react';
import {
  SkillDetailPage,
  SkillListPage,
  type SkillListViewState,
} from '@batonai/feature-agent/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import {
  IUiConfigurationService,
  type PageSlotProps,
  type UITabScope,
} from '../../ui-configuration.interface';
import { agentRoutes, skillRoutes } from './agent-routes';

const viewStates = new WeakMap<UITabScope, SkillListViewState>();

function listViewState(scope: UITabScope): SkillListViewState {
  let state = viewStates.get(scope);
  if (!state) {
    state = { scrollTop: 0 };
    viewStates.set(scope, state);
  }
  return state;
}

export const SkillRoute = observer(function SkillRoute({
  params,
  pageId,
  tabScope,
}: PageSlotProps) {
  const ui = useService(IUiConfigurationService);
  const { skillId } = params;
  const list = usePersistCallback(() => ui.navigatePage(skillRoutes.list));
  const openSkill = usePersistCallback((id: string) =>
    ui.openPage(skillRoutes.detail, { skillId: id }),
  );
  const openAgent = usePersistCallback((agentId: string) =>
    ui.openPage(agentRoutes.detail, { agentId }),
  );
  const deleted = usePersistCallback(() => {
    const tab = ui.model.tabs.find(({ id }) => ui.getTabScope(id) === tabScope);
    list();
    if (tab) {
      ui.closeTab(tab.id);
    }
  });

  if (pageId === skillRoutes.detail && skillId) {
    return (
      <SkillDetailPage
        key={skillId}
        skillId={skillId}
        onOpenList={list}
        onOpenAgent={openAgent}
        onDeleted={deleted}
      />
    );
  }
  return <SkillListPage onOpen={openSkill} viewState={listViewState(tabScope)} />;
});
