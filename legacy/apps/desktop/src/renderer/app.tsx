import { useService } from '@batonai/bedrock/di/react';
import { IAgentConversationService } from '@batonai/feature-agent-conversation';
import { ConversationProjectPickerDialog } from '@batonai/feature-agent-conversation/views';
import { ITaskBoardService } from '@batonai/feature-task-board';
import { detectShortcutPlatform, usePersistCallback, useTranslator } from '@batonai/ui';
import { AlertDialog, AppShell, IconRail, IconRailItem, Toaster } from '@batonai/ui/components';
import { Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useId, useMemo, useState } from 'react';
import { AppCommandPalette } from './app-command-palette';
import { AppTopBar } from './app-top-bar';
import { desktopMessages } from './desktop-i18n';
import { agentRoutes } from './ui-configuration/registrations/agent/agent-routes';
import {
  ConversationChromeContext,
  type ConversationChromeValue,
} from './ui-configuration/registrations/agent-conversation/conversation-chrome-context';
import { conversationRoutes } from './ui-configuration/registrations/agent-conversation/conversation-routes';
import { taskBoardRoutes } from './ui-configuration/registrations/task-board/task-board-routes';
import { IUiConfigurationService } from './ui-configuration/ui-configuration.interface';
import { NavigationEntry } from './ui-configuration/views/navigation-entry';
import { PageContainer } from './ui-configuration/views/page-container';
import { useAppDialogs } from './use-app-dialogs';

const searchShortcut = ['Mod', 'K'] as const;
const sidebarStorageKey = 'batonai.ui.conversationSidebarOpen.v1';
const sidebarWidthStorageKey = 'batonai.ui.conversationSidebarWidth.v1';
const defaultSidebarWidth = 276;
const minSidebarWidth = 240;
const maxSidebarWidth = 420;

function clampSidebarWidth(width: number): number {
  return Math.min(maxSidebarWidth, Math.max(minSidebarWidth, Math.round(width)));
}

function readSidebarOpen(): boolean {
  try {
    return window.localStorage.getItem(sidebarStorageKey) !== 'false';
  } catch {
    return true;
  }
}

function readSidebarWidth(): number {
  try {
    const raw = window.localStorage.getItem(sidebarWidthStorageKey);
    const parsed = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(parsed) ? clampSidebarWidth(parsed) : defaultSidebarWidth;
  } catch {
    return defaultSidebarWidth;
  }
}

export const App = observer(function App() {
  const t = useTranslator(desktopMessages);
  const configuration = useService(IUiConfigurationService);
  const conversations = useService(IAgentConversationService);
  const taskBoard = useService(ITaskBoardService);
  const { navigation, tabs, activeTabId, leaveConfirmation } = configuration.model;
  const active = tabs.find(({ id }) => id === activeTabId);
  const isConversationRoute = active?.ownerPageId === conversationRoutes.list;
  const isAgentChatRoute =
    active?.pageId === agentRoutes.chat || active?.pageId === agentRoutes.newChat;
  const isTaskBoardRoute = active?.ownerPageId === taskBoardRoutes.board;
  const panelId = useId();
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarOpen);
  const [sidebarWidth, setSidebarWidthState] = useState(readSidebarWidth);
  const [projectFilter, setProjectFilter] = useState<string | undefined>();

  const setSidebarWidth = usePersistCallback((width: number) => {
    const clamped = clampSidebarWidth(width);
    setSidebarWidthState(clamped);
    try {
      window.localStorage.setItem(sidebarWidthStorageKey, String(clamped));
    } catch {
      // Ignore private browsing or disabled storage errors.
    }
  });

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

  const toggleWorkPanel = usePersistCallback(() => taskBoard.toggleWorkPanel());
  const showSidebarToggle = isConversationRoute || isAgentChatRoute || isTaskBoardRoute;
  const activeSidebarOpen = isTaskBoardRoute ? taskBoard.board.workPanelOpen : sidebarOpen;
  const activeToggleSidebar = isTaskBoardRoute ? toggleWorkPanel : toggleSidebar;
  const dialogs = useAppDialogs({
    configuration,
    conversations,
    active,
    isConversationRoute,
    showSidebarToggle,
    projectFilter,
    panelId,
    toggleSidebar: activeToggleSidebar,
  });

  const openSettings = usePersistCallback(() => configuration.navigatePage('settings'));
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
      openNewConversationPicker: dialogs.openNewConversationPicker,
    }),
    [dialogs.openNewConversationPicker, projectFilter, sidebarOpen, sidebarWidth],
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
              label={t('search')}
              icon={<Search />}
              shortcut={searchShortcut}
              onClick={dialogs.openSearch}
            />
            {otherPrimaryNav.map(({ id }) => (
              <NavigationEntry key={id} pageId={id} active={id === active?.ownerPageId} />
            ))}
          </IconRail>
        }
        topBar={
          <AppTopBar
            panelId={panelId}
            showSidebarToggle={showSidebarToggle}
            sidebarOpen={activeSidebarOpen}
            onToggleSidebar={activeToggleSidebar}
            onOpenSettings={openSettings}
          />
        }
      >
        <PageContainer panelId={panelId} />
        <Toaster />
        <AlertDialog
          open={Boolean(leaveConfirmation)}
          title={t('discardChangesTitle')}
          description={leaveConfirmation ?? ''}
          confirmLabel={t('discard')}
          onConfirm={confirmLeave}
          onOpenChange={cancelLeave}
        />
        <AppCommandPalette
          open={dialogs.searchOpen}
          onOpenChange={dialogs.changeSearch}
          onCloseAutoFocus={dialogs.closeSearch}
          onToggleSidebar={toggleSidebar}
          onNewConversation={dialogs.openPickerFromCommandPalette}
        />
        <ConversationProjectPickerDialog
          open={dialogs.pickerOpen}
          onOpenChange={dialogs.changePickerOpen}
          onCloseAutoFocus={dialogs.closePicker}
          onSelectProject={dialogs.selectProjectFromPicker}
          onBack={dialogs.canReturnToSearch ? dialogs.backFromPicker : undefined}
          currentProjectId={dialogs.currentProjectId}
          currentCwd={dialogs.currentCwd}
        />
      </AppShell>
    </ConversationChromeContext.Provider>
  );
});
