import { useService } from '@batonai/bedrock/di/react';
import { ConversationPage, ConversationSubtasksView } from '@batonai/feature-conversation/views';
import { ConversationSidebar } from '@batonai/feature-conversation-list/views';
import { usePersistCallback, useTheme, useTranslator } from '@batonai/ui';
import {
  AnchoredToastProvider,
  Button,
  SharedTooltipProvider,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  ToastProvider,
  WorkspaceConnectionBadge,
} from '@batonai/ui/components';
import { ArrowLeft, ArrowRight, BatonMark, Moon, Sun } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { MemoryRouter, useMatch, useNavigate } from 'react-router';
import { desktopMessages } from '../../desktop-i18n';
import { IShellService } from '../shell.interface';
import { CommandPaletteHost } from './command-palette-host';
import { RightPanelHost } from './right-panel-host';

const ShellContent = observer(function ShellContent() {
  const shell = useService(IShellService);
  const t = useTranslator(desktopMessages);
  const theme = useTheme();
  const navigate = useNavigate();
  const conversationMatch = useMatch('/c/:conversationId');
  const draftMatch = useMatch('/draft/:draftId');

  const handleSidebarOpenChange = usePersistCallback((open: boolean) => {
    shell.setSidebarOpen(open);
  });
  const handleSidebarWidthChange = usePersistCallback((width: number) => {
    shell.setSidebarWidth(width);
  });
  const handleGoBack = usePersistCallback(() => {
    void navigate(-1);
  });
  const handleGoForward = usePersistCallback(() => {
    void navigate(1);
  });
  const handleToggleDetails = usePersistCallback(() => {
    shell.toggleDetailsPanel();
  });
  const handleToggleRightPanel = usePersistCallback(() => {
    if (shell.model.rightPanelOpen) {
      shell.closeRightPanel();
    } else {
      shell.openRightPanel();
    }
  });
  const handleOpenSubtasksPanel = usePersistCallback(() => {
    shell.openRightPanel('subtasks');
  });
  const handleOpenConversation = usePersistCallback((conversationId: string) => {
    void navigate(`/c/${conversationId}`);
  });
  const handleOpenDraft = usePersistCallback((draftId: string) => {
    void navigate(`/draft/${draftId}`);
  });
  const handleToggleTheme = usePersistCallback(() => {
    theme.setMode(theme.resolvedTheme === 'dark' ? 'light' : 'dark');
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || !(event.metaKey || event.ctrlKey)) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        shell.setCommandPaletteOpen(!shell.model.commandPaletteOpen);
      } else if (key === 'b') {
        event.preventDefault();
        shell.toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [shell]);

  const daemonLabel =
    shell.model.daemonStatus === 'connected'
      ? t('daemonConnected')
      : shell.model.daemonStatus === 'disconnected'
        ? t('daemonDisconnected')
        : t('daemonConnecting');

  return (
    <SidebarProvider
      open={shell.model.sidebarOpen}
      onOpenChange={handleSidebarOpenChange}
      width={shell.model.sidebarWidth}
      onWidthChange={handleSidebarWidthChange}
    >
      <Sidebar>
        <SidebarHeader className="baton-drag-region h-(--baton-workspace-topbar-height) flex-row items-center justify-between pl-20 pr-2">
          <div className="flex items-center gap-2">
            <BatonMark className="size-4 shrink-0 text-foreground" aria-hidden />
            <span className="text-sm font-medium text-sidebar-foreground">{t('brandName')}</span>
          </div>
          <div className="flex items-center gap-0.5">
            <Button variant="ghost" size="icon-xs" aria-label={t('navBack')} onClick={handleGoBack}>
              <ArrowLeft className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('navForward')}
              onClick={handleGoForward}
            >
              <ArrowRight className="size-3.5" />
            </Button>
            <SidebarTrigger />
          </div>
        </SidebarHeader>
        <SidebarContent>
          <ConversationSidebar
            onOpenConversation={handleOpenConversation}
            onOpenDraft={handleOpenDraft}
          />
        </SidebarContent>
        <SidebarFooter className="flex-row items-center justify-between px-3 py-2">
          <WorkspaceConnectionBadge status={shell.model.daemonStatus} label={daemonLabel} />
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t('toggleTheme')}
            onClick={handleToggleTheme}
            className="text-sidebar-muted-foreground hover:text-sidebar-foreground"
          >
            {theme.resolvedTheme === 'dark' ? (
              <Sun className="size-3.5" />
            ) : (
              <Moon className="size-3.5" />
            )}
          </Button>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <ConversationPage
              conversationId={conversationMatch?.params.conversationId}
              draftId={draftMatch?.params.draftId}
              detailsOpen={shell.model.detailsPanelOpen}
              rightPanelOpen={shell.model.rightPanelOpen}
              headerLeadingSlot={!shell.model.sidebarOpen ? <SidebarTrigger /> : undefined}
              onToggleDetails={handleToggleDetails}
              onToggleRightPanel={handleToggleRightPanel}
              onOpenSubtasksPanel={handleOpenSubtasksPanel}
              onNavigateConversation={handleOpenConversation}
            />
          </div>
          <RightPanelHost subtasksContent={<ConversationSubtasksView />} />
        </div>
      </SidebarInset>
      <CommandPaletteHost />
    </SidebarProvider>
  );
});

const INITIAL_ENTRIES = ['/'];

export const AppShell = observer(function AppShell() {
  return (
    <MemoryRouter initialEntries={INITIAL_ENTRIES}>
      <SharedTooltipProvider>
        <ToastProvider>
          <AnchoredToastProvider>
            <div className="h-dvh w-screen overflow-hidden">
              <ShellContent />
            </div>
          </AnchoredToastProvider>
        </ToastProvider>
      </SharedTooltipProvider>
    </MemoryRouter>
  );
});
