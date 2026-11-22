import { useService } from '@batonai/bedrock/di/react';
import { detectShortcutPlatform, usePersistCallback } from '@batonai/ui';
import {
  AlertDialog,
  AppShell,
  CommandDialog,
  type CommandOption,
  IconRail,
  IconRailItem,
  TabBar,
  type TabBarHistory,
  type TabBarTab,
  Toaster,
} from '@batonai/ui/components';
import { Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useId, useMemo, useRef, useState } from 'react';
import { IUiConfigurationService } from './ui-configuration/ui-configuration.interface';
import { NavigationEntry } from './ui-configuration/views/navigation-entry';
import { PageContainer } from './ui-configuration/views/page-container';
import { useTabShortcuts } from './ui-configuration/views/use-tab-shortcuts';

const searchShortcut = ['Mod', 'K'] as const;

export const App = observer(function App() {
  const configuration = useService(IUiConfigurationService);
  const { navigation, tabs, activeTabId, leaveConfirmation } = configuration.model;
  const active = tabs.find(({ id }) => id === activeTabId);
  const [searchOpen, setSearchOpen] = useState(false);
  const panelId = useId();
  const restoreFocus = useRef<HTMLElement | null>(null);
  useTabShortcuts(configuration, searchOpen);

  const changeSearch = usePersistCallback((next: boolean) => {
    if (next && !searchOpen) {
      const focused = document.activeElement;
      restoreFocus.current = focused instanceof HTMLElement ? focused : null;
    }
    setSearchOpen(next);
  });
  const openSearch = usePersistCallback(() => changeSearch(true));
  const closeSearch = usePersistCallback((event: Event) => {
    const target = restoreFocus.current;
    if (target?.isConnected) {
      event.preventDefault();
      target.focus();
    }
    restoreFocus.current = null;
  });

  const openPage = usePersistCallback((pageId: string) => configuration.openPage(pageId));
  const selectTab = usePersistCallback((tabId: string) => configuration.selectTab(tabId));
  const closeTab = usePersistCallback((tabId: string) => configuration.closeTab(tabId));
  const closeOthers = usePersistCallback((tabId: string) => configuration.closeOtherTabs(tabId));
  const confirmLeave = usePersistCallback(() => configuration.resolveLeave(true));
  const cancelLeave = usePersistCallback((open: boolean) => {
    if (!open) {
      configuration.resolveLeave(false);
    }
  });
  const openNewTab = usePersistCallback(() => configuration.openNewTab());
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

  const options = useMemo<readonly CommandOption[]>(
    () =>
      navigation.map(({ id, title, icon: Icon }) => ({
        value: id,
        label: title,
        icon: <Icon />,
      })),
    [navigation],
  );
  const tabItems = useMemo<readonly TabBarTab[]>(
    () =>
      tabs.map(({ id, title, icon: Icon }) => ({
        id,
        title,
        icon: <Icon />,
      })),
    [tabs],
  );
  const entries = (area: 'primary' | 'footer') =>
    navigation
      .filter((page) => page.navigation?.area === area)
      .map(({ id }) => (
        <NavigationEntry key={id} pageId={id} active={id === active?.ownerPageId} />
      ));

  return (
    <AppShell
      titleBarInset={detectShortcutPlatform() === 'mac' ? 'mac' : 'none'}
      rail={
        <IconRail footer={entries('footer')}>
          <IconRailItem
            label="搜索"
            icon={<Search />}
            shortcut={searchShortcut}
            onClick={openSearch}
          />
          {entries('primary')}
        </IconRail>
      }
      tabBar={
        <TabBar
          tabs={tabItems}
          activeId={activeTabId ?? ''}
          panelId={panelId}
          history={history}
          onSelect={selectTab}
          onClose={closeTab}
          onCloseOthers={closeOthers}
          onNewTab={openNewTab}
        />
      }
    >
      <PageContainer panelId={panelId} />
      <Toaster />
      <AlertDialog
        open={Boolean(leaveConfirmation)}
        title="放弃未保存的改动？"
        description={leaveConfirmation ?? ''}
        confirmLabel="放弃"
        onConfirm={confirmLeave}
        onOpenChange={cancelLeave}
      />
      <CommandDialog
        open={searchOpen}
        onOpenChange={changeSearch}
        onCloseAutoFocus={closeSearch}
        options={options}
        onSelect={openPage}
        placeholder="搜索功能入口…"
      />
    </AppShell>
  );
});
