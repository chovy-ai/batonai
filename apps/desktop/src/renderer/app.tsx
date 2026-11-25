import { useService } from '@batonai/bedrock/di/react';
import { detectShortcutPlatform, usePersistCallback } from '@batonai/ui';
import { AlertDialog, AppShell, IconRail, IconRailItem, Toaster } from '@batonai/ui/components';
import { Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useId, useMemo, useRef, useState } from 'react';
import { AppCommandPalette } from './app-command-palette';
import { AppTopBar } from './app-top-bar';
import {
  ConversationChromeContext,
  type ConversationChromeValue,
} from './ui-configuration/registrations/agent-conversation/conversation-chrome-context';
import { conversationRoutes } from './ui-configuration/registrations/agent-conversation/conversation-routes';
import { IUiConfigurationService } from './ui-configuration/ui-configuration.interface';
import { NavigationEntry } from './ui-configuration/views/navigation-entry';
import { PageContainer } from './ui-configuration/views/page-container';
import { useTabShortcuts } from './ui-configuration/views/use-tab-shortcuts';

const searchShortcut = ['Mod', 'K'] as const;
const sidebarStorageKey = 'batonai.ui.conversationSidebarOpen.v1';
const defaultSidebarWidth = 288;

function readSidebarOpen(): boolean {
  try {
    return window.localStorage.getItem(sidebarStorageKey) !== 'false';
  } catch {
    return true;
  }
}

export const App = observer(function App() {
  const configuration = useService(IUiConfigurationService);
  const { navigation, tabs, activeTabId, leaveConfirmation } = configuration.model;
  const active = tabs.find(({ id }) => id === activeTabId);
  const isConversationRoute = active?.ownerPageId === conversationRoutes.list;
  const panelId = useId();
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarOpen);
  const [sidebarWidth, setSidebarWidth] = useState(defaultSidebarWidth);
  const [projectFilter, setProjectFilter] = useState<string | undefined>();
  const restoreFocus = useRef<HTMLElement | null>(null);

  const toggleSidebar = usePersistCallback(() => {
    setSidebarOpen((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(sidebarStorageKey, String(next));
      } catch {
        // Ignore private browsing or disabled storage errors.
      }
      return next;
    });
  });

  useTabShortcuts(configuration, {
    dialogOpen: searchOpen,
    onToggleSidebar: isConversationRoute ? toggleSidebar : undefined,
  });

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

  const openSettings = usePersistCallback(() => configuration.openPage('settings'));
  const confirmLeave = usePersistCallback(() => configuration.resolveLeave(true));
  const cancelLeave = usePersistCallback((open: boolean) => {
    if (!open) {
      configuration.resolveLeave(false);
    }
  });

  const conversationChrome = useMemo<ConversationChromeValue>(
    () => ({
      sidebarOpen,
      toggleSidebar,
      sidebarWidth,
      setSidebarWidth,
      projectFilter,
      setProjectFilter,
    }),
    [projectFilter, sidebarOpen, sidebarWidth],
  );

  const primaryNavigation = navigation.filter((page) => page.navigation?.area === 'primary');
  const conversationNav = primaryNavigation.find(({ id }) => id === conversationRoutes.list);
  const otherPrimaryNav = primaryNavigation.filter(({ id }) => id !== conversationRoutes.list);
  const footerNavigation = navigation.filter((page) => page.navigation?.area === 'footer');

  return (
    <ConversationChromeContext.Provider value={conversationChrome}>
      <AppShell
        titleBarInset={detectShortcutPlatform() === 'mac' ? 'mac' : 'none'}
        rail={
          <IconRail
            footer={footerNavigation.map(({ id }) => (
              <NavigationEntry key={id} pageId={id} active={id === active?.ownerPageId} />
            ))}
          >
            {conversationNav && (
              <NavigationEntry
                key={conversationNav.id}
                pageId={conversationNav.id}
                active={conversationNav.id === active?.ownerPageId}
              />
            )}
            <IconRailItem
              label="搜索"
              icon={<Search />}
              shortcut={searchShortcut}
              onClick={openSearch}
            />
            {otherPrimaryNav.map(({ id }) => (
              <NavigationEntry key={id} pageId={id} active={id === active?.ownerPageId} />
            ))}
          </IconRail>
        }
        topBar={
          <AppTopBar
            panelId={panelId}
            isConversationRoute={isConversationRoute}
            sidebarOpen={sidebarOpen}
            onToggleSidebar={toggleSidebar}
            onOpenSettings={openSettings}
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
        <AppCommandPalette
          open={searchOpen}
          onOpenChange={changeSearch}
          onCloseAutoFocus={closeSearch}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={toggleSidebar}
        />
      </AppShell>
    </ConversationChromeContext.Provider>
  );
});
