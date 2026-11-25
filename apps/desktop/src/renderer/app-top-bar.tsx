import { useService } from '@batonai/bedrock/di/react';
import { IDaemonStatusService } from '@batonai/feature-daemon-status';
import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  Kbd,
  Spinner,
  TabBar,
  type TabBarHistory,
  type TabBarTab,
  Tooltip,
} from '@batonai/ui/components';
import { PanelLeftClose, PanelLeftOpen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IUiConfigurationService } from './ui-configuration/ui-configuration.interface';

const sidebarShortcut = ['Mod', 'B'] as const;

interface AppTopBarProps {
  readonly panelId: string;
  readonly isConversationRoute: boolean;
  readonly sidebarOpen: boolean;
  readonly onToggleSidebar: () => void;
  readonly onOpenSettings: () => void;
}

const DaemonTopBarStatus = observer(function DaemonTopBarStatus({
  onOpenSettings,
}: {
  readonly onOpenSettings: () => void;
}) {
  const { status, error } = useService(IDaemonStatusService).model;
  if (status === 'connected' && !error) {
    return null;
  }
  if (status === 'connecting' && !error) {
    return (
      <Button variant="ghost" size="sm" onClick={onOpenSettings}>
        <Spinner size="sm" />
        <span>正在重新连接…</span>
      </Button>
    );
  }
  return (
    <Button variant="destructive" size="sm" onClick={onOpenSettings}>
      本地服务连接失败
    </Button>
  );
});

export const AppTopBar = observer(function AppTopBar({
  panelId,
  isConversationRoute,
  sidebarOpen,
  onToggleSidebar,
  onOpenSettings,
}: AppTopBarProps) {
  const configuration = useService(IUiConfigurationService);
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

  const tabItems: TabBarTab[] = tabs.map(({ id, title, icon: Icon }) => ({
    id,
    title,
    icon: <Icon />,
  }));

  const leading = isConversationRoute ? (
    <Tooltip
      side="bottom"
      content={
        <span className="flex items-center gap-2">
          {sidebarOpen ? '收起对话栏' : '展开对话栏'} <Kbd keys={sidebarShortcut} />
        </span>
      }
    >
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={sidebarOpen ? '收起对话栏' : '展开对话栏'}
        aria-expanded={sidebarOpen}
        onClick={onToggleSidebar}
      >
        {sidebarOpen ? <PanelLeftClose aria-hidden="true" /> : <PanelLeftOpen aria-hidden="true" />}
      </Button>
    </Tooltip>
  ) : undefined;

  return (
    <TabBar
      tabs={tabItems}
      activeId={activeTabId ?? ''}
      panelId={panelId}
      leading={leading}
      history={history}
      onSelect={selectTab}
      onClose={closeTab}
      onCloseOthers={closeOtherTabs}
      onNewTab={openNewTab}
      trailing={<DaemonTopBarStatus onOpenSettings={onOpenSettings} />}
    />
  );
});
