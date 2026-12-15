import { useService } from '@batonai/bedrock/di/react';
import { IConversationService } from '@batonai/feature-conversation';
import { IPullRequestService } from '@batonai/feature-pull-request';
import { buildPullRequestsRouteUrl } from '@batonai/feature-pull-request/views';
import { ISettingsService } from '@batonai/feature-settings';
import { formatShortcut, usePersistCallback, useTheme, useTranslator } from '@batonai/ui';
import {
  InlineButton,
  SharedTooltipTrigger,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
  WorkspaceConnectionBadge,
} from '@batonai/ui/components';
import {
  ArrowLeft,
  Brain,
  Command,
  GitPullRequestArrow,
  Moon,
  Settings,
  Sun,
  Undo2,
} from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMatch, useNavigate } from 'react-router';
import { desktopMessages } from '../../desktop-i18n';
import { IShellService } from '../contract/shell.interface';
import { getLastMainAppHref } from './use-app-shell-state';

export const SidebarUtilityFooter = observer(function SidebarUtilityFooter() {
  const shell = useService(IShellService);
  const conversationList = useService(IConversationService).list;
  const pullRequest = useService(IPullRequestService);
  const settings = useService(ISettingsService);
  const t = useTranslator(desktopMessages);
  const theme = useTheme();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();
  const isPullRequestsActive = Boolean(useMatch('/pulls'));
  const isMemoryRoute = Boolean(useMatch('/memory'));

  const closeMobileSidebar = usePersistCallback(() => {
    if (isMobile) {
      setOpenMobile(false);
    }
  });
  const handleOpenPullRequests = usePersistCallback(() => {
    closeMobileSidebar();
    void navigate(buildPullRequestsRouteUrl(pullRequest.model.list.preferences));
  });
  const handleBackToMainApp = usePersistCallback(() => {
    closeMobileSidebar();
    void navigate(getLastMainAppHref());
  });
  const handleOpenCommandPalette = usePersistCallback(() => {
    closeMobileSidebar();
    shell.setCommandPaletteOpen(true);
  });
  const handleOpenSettings = usePersistCallback(() => {
    closeMobileSidebar();
    settings.open();
  });
  const handleToggleMemory = usePersistCallback(() => {
    closeMobileSidebar();
    void navigate(isMemoryRoute ? '/' : '/memory');
  });
  const handleToggleTheme = usePersistCallback(() => {
    theme.setMode(theme.resolvedTheme === 'dark' ? 'light' : 'dark');
  });
  const handleUndoArchive = usePersistCallback(() => {
    void conversationList.undoLastArchive();
  });

  const daemonLabel =
    shell.model.daemonStatus === 'disconnected' ? t('daemonDisconnected') : t('daemonConnecting');
  const commandShortcut = formatShortcut(['Mod', 'k']);
  const settingsShortcut = formatShortcut(['Mod', ',']);
  const undoShortcut = formatShortcut(['Mod', 'z']);
  const undoNotice = conversationList.model.undoNotice;

  return (
    <SidebarFooter>
      <div className="-mb-1 flex flex-col gap-2 empty:hidden">
        {shell.model.daemonStatus !== 'connected' ? (
          <WorkspaceConnectionBadge status={shell.model.daemonStatus} label={daemonLabel} />
        ) : null}
      </div>
      <SidebarMenu className="flex-row items-center">
        {isPullRequestsActive ? (
          <SidebarMenuItem className="min-w-0 flex-1">
            <SidebarMenuButton onClick={handleBackToMainApp}>
              <ArrowLeft className="size-4" aria-hidden />
              <span>{t('backToWorkspace')}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : (
          <>
            <SidebarMenuItem className="shrink-0">
              <SharedTooltipTrigger
                label={t('openSettingsTooltip', { shortcut: settingsShortcut })}
                side="top"
              >
                <SidebarMenuButton
                  size="icon"
                  isActive={settings.model.open}
                  aria-label={t('openSettings')}
                  onClick={handleOpenSettings}
                >
                  <Settings className="size-4" />
                </SidebarMenuButton>
              </SharedTooltipTrigger>
            </SidebarMenuItem>
            <SidebarMenuItem className="shrink-0">
              <SharedTooltipTrigger label={t('openPullRequests')} side="top">
                <SidebarMenuButton
                  size="icon"
                  aria-label={t('openPullRequests')}
                  onClick={handleOpenPullRequests}
                >
                  <GitPullRequestArrow className="size-4" />
                </SidebarMenuButton>
              </SharedTooltipTrigger>
            </SidebarMenuItem>
            <SidebarMenuItem className="shrink-0">
              <SharedTooltipTrigger
                label={t('openCommandPaletteTooltip', { shortcut: commandShortcut })}
                side="top"
              >
                <SidebarMenuButton
                  size="icon"
                  aria-label={t('openCommandPalette')}
                  onClick={handleOpenCommandPalette}
                >
                  <Command className="size-4" />
                </SidebarMenuButton>
              </SharedTooltipTrigger>
            </SidebarMenuItem>
            <SidebarMenuItem className="shrink-0">
              <SharedTooltipTrigger label={t('openMemoryTooltip')} side="top">
                <SidebarMenuButton
                  size="icon"
                  isActive={isMemoryRoute}
                  aria-label={t('openMemory')}
                  onClick={handleToggleMemory}
                >
                  <Brain className="size-4" />
                </SidebarMenuButton>
              </SharedTooltipTrigger>
            </SidebarMenuItem>
            <SidebarMenuItem className="shrink-0">
              <SharedTooltipTrigger label={t('toggleTheme')} side="top">
                <SidebarMenuButton
                  size="icon"
                  aria-label={t('toggleTheme')}
                  onClick={handleToggleTheme}
                >
                  {theme.resolvedTheme === 'dark' ? (
                    <Sun className="size-4" />
                  ) : (
                    <Moon className="size-4" />
                  )}
                </SidebarMenuButton>
              </SharedTooltipTrigger>
            </SidebarMenuItem>
          </>
        )}
        {undoNotice ? (
          <SidebarMenuItem className="flex min-w-0 flex-1 items-center">
            <div
              data-slot="sidebar-undo-notice"
              role="status"
              aria-live="polite"
              className="flex h-6 min-w-0 flex-1 items-center justify-end gap-1.5 overflow-hidden text-2xs whitespace-nowrap text-sidebar-muted-foreground"
            >
              <span className="truncate">{t('undoArchivedSummary')}</span>
              <InlineButton
                onClick={handleUndoArchive}
                className="inline-flex shrink-0 items-center gap-1 text-2xs"
              >
                <Undo2 className="size-3 shrink-0" aria-hidden />
                <span>{t('undoActionLabel', { shortcut: undoShortcut })}</span>
              </InlineButton>
            </div>
          </SidebarMenuItem>
        ) : null}
      </SidebarMenu>
    </SidebarFooter>
  );
});
