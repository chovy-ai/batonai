import { useService } from '@batonai/bedrock/di/react';
import { IDaemonStatusService } from '@batonai/feature-daemon-status';
import { ITaskBoardService } from '@batonai/feature-task-board';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  Kbd,
  Spinner,
  TabBar,
  type TabBarHistory,
  type TabBarTab,
  Tooltip,
} from '@batonai/ui/components';
import { PanelLeft } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { desktopMessages, resolveDesktopPageTitle } from './desktop-i18n';
import { agentRoutes } from './ui-configuration/registrations/agent/agent-routes';
import { taskBoardRoutes } from './ui-configuration/registrations/task-board/task-board-routes';
import { IUiConfigurationService } from './ui-configuration/ui-configuration.interface';

const sidebarShortcut = ['Mod', 'B'] as const;
const taskViewTitleKeys = new Map<
  ITaskBoardService['board']['viewPreset'],
  'taskViewAll' | 'taskViewMine' | 'taskViewAgents' | 'taskViewUnread'
>([
  ['all', 'taskViewAll'],
  ['my_issues', 'taskViewMine'],
  ['my_agents', 'taskViewAgents'],
  ['unread', 'taskViewUnread'],
]);

interface AppTopBarProps {
  readonly panelId: string;
  readonly showSidebarToggle: boolean;
  readonly sidebarOpen: boolean;
  readonly onToggleSidebar: () => void;
  readonly onOpenSettings: () => void;
}

const DaemonTopBarStatus = observer(function DaemonTopBarStatus({
  onOpenSettings,
}: {
  readonly onOpenSettings: () => void;
}) {
  const t = useTranslator(desktopMessages);
  const { status, error } = useService(IDaemonStatusService).model;
  if (status === 'connected' && !error) {
    return null;
  }
  if (status === 'connecting' && !error) {
    return (
      <Button variant="ghost" size="sm" onClick={onOpenSettings}>
        <Spinner size="sm" />
        <span>{t('reconnecting')}</span>
      </Button>
    );
  }
  return (
    <Button variant="destructive" size="sm" onClick={onOpenSettings}>
      {t('daemonFailed')}
    </Button>
  );
});

export const AppTopBar = observer(function AppTopBar({
  panelId,
  showSidebarToggle,
  sidebarOpen,
  onToggleSidebar,
  onOpenSettings,
}: AppTopBarProps) {
  const locale = useLocale();
  const t = useTranslator(desktopMessages);
  const configuration = useService(IUiConfigurationService);
  const taskBoard = useService(ITaskBoardService);
  const { tabs, activeTabId } = configuration.model;
  const active = tabs.find(({ id }) => id === activeTabId);

  const selectTab = usePersistCallback((id: string) => configuration.selectTab(id));
  const closeTab = usePersistCallback((id: string) => configuration.closeTab(id));
  const closeOtherTabs = usePersistCallback((id: string) => configuration.closeOtherTabs(id));
  const openNewTab = usePersistCallback(() => {
    configuration.openNewTab();
  });
  const goBack = usePersistCallback(() => configuration.goBack());
  const goForward = usePersistCallback(() => configuration.goForward());

  const history = useMemo<TabBarHistory>(
    () => ({
      canGoBack: active?.canGoBack ?? false,
      canGoForward: active?.canGoForward ?? false,
      onBack: goBack,
      onForward: goForward,
    }),
    [active?.canGoBack, active?.canGoForward],
  );

  void locale;
  const tabItems: TabBarTab[] = tabs.map(({ id, pageId, title, icon: Icon }) => {
    const page = configuration.getPage(pageId);
    const displayTitle =
      pageId === taskBoardRoutes.board
        ? t(taskViewTitleKeys.get(taskBoard.board.viewPreset) ?? 'taskViewAll')
        : page && title === page.title
          ? resolveDesktopPageTitle(pageId, title)
          : title;
    return {
      id,
      title: displayTitle,
      icon: <Icon />,
    };
  });

  const taskPage = Object.values(taskBoardRoutes).some((pageId) => pageId === active?.pageId);
  const agentPage = Object.values(agentRoutes).some((pageId) => pageId === active?.pageId);
  const sidebarToggleLabel = taskPage
    ? t(sidebarOpen ? 'collapseWorkPanel' : 'expandWorkPanel')
    : t(sidebarOpen ? 'collapseSidebar' : 'expandSidebar');
  const leading = showSidebarToggle ? (
    <Tooltip
      side="bottom"
      content={
        <span className="flex items-center gap-2">
          {sidebarToggleLabel} <Kbd keys={sidebarShortcut} />
        </span>
      }
    >
      <Button
        variant="subtle"
        size="icon-sm"
        aria-label={sidebarToggleLabel}
        aria-expanded={sidebarOpen}
        onClick={onToggleSidebar}
      >
        <PanelLeft size={16} aria-hidden="true" />
      </Button>
    </Tooltip>
  ) : undefined;

  return (
    <TabBar
      density={taskPage || agentPage ? 'task' : 'default'}
      tabs={tabItems}
      activeId={activeTabId ?? ''}
      panelId={panelId}
      leading={leading}
      history={history}
      onSelect={selectTab}
      onClose={closeTab}
      onCloseOthers={closeOtherTabs}
      onNewTab={openNewTab}
      trailing={
        <div className="flex items-center gap-1">
          <DaemonTopBarStatus onOpenSettings={onOpenSettings} />
        </div>
      }
    />
  );
});
