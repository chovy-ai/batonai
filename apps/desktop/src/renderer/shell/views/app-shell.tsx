import { useService } from '@batonai/bedrock/di/react';
import { ConversationPage, ConversationSubtasksView } from '@batonai/feature-conversation/views';
import { IConversationListService } from '@batonai/feature-conversation-list';
import { ConversationSidebar } from '@batonai/feature-conversation-list/views';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AnchoredToastProvider,
  Button,
  SharedTooltipProvider,
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  ToastProvider,
} from '@batonai/ui/components';
import { ArrowLeft, ArrowRight, BatonMark } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo } from 'react';
import { MemoryRouter, useMatch, useNavigate } from 'react-router';
import { desktopMessages } from '../../desktop-i18n';
import { IShellService } from '../shell.interface';
import { CommandPaletteHost } from './command-palette-host';
import { RightPanelHost } from './right-panel-host';
import { SidebarUtilityFooter } from './sidebar-utility-footer';

const ShellContent = observer(function ShellContent() {
  const shell = useService(IShellService);
  const conversationList = useService(IConversationListService);
  const t = useTranslator(desktopMessages);
  const navigate = useNavigate();
  const conversationMatch = useMatch('/c/:conversationId');
  const draftMatch = useMatch('/draft/:draftId');

  const projects = useMemo(
    () =>
      conversationList.model.projects.map((item) => ({
        id: item.id,
        title: item.title,
        path: item.path,
      })),
    [conversationList.model.projects],
  );

  const handleSidebarOpenChange = usePersistCallback((open: boolean) => shell.setSidebarOpen(open));
  const handleSidebarWidthChange = usePersistCallback((w: number) => shell.setSidebarWidth(w));
  const handleGoBack = usePersistCallback(() => void navigate(-1));
  const handleGoForward = usePersistCallback(() => void navigate(1));
  const handleToggleDetails = usePersistCallback(() => shell.toggleDetailsPanel());
  const handleToggleRightPanel = usePersistCallback(() => {
    if (shell.model.rightPanelOpen) {
      shell.closeRightPanel();
    } else {
      shell.openRightPanel();
    }
  });
  const handleOpenSubtasksPanel = usePersistCallback(() => shell.openRightPanel('subtasks'));
  const handleOpenConversation = usePersistCallback((id: string) => void navigate(`/c/${id}`));
  const handleOpenDraft = usePersistCallback(
    (draftId: string) => void navigate(`/draft/${draftId}`),
  );
  const handleAddProject = usePersistCallback(() => void conversationList.addProject());
  const handleNewInProject = usePersistCallback((projectId?: string) => {
    const draft = conversationList.createDraft(projectId);
    void navigate(`/draft/${draft.draftId}`);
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
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shell]);

  return (
    <SidebarProvider
      open={shell.model.sidebarOpen}
      onOpenChange={handleSidebarOpenChange}
      width={shell.model.sidebarWidth}
      onWidthChange={handleSidebarWidthChange}
    >
      <Sidebar>
        <SidebarHeader className="baton-drag-region h-(--baton-workspace-topbar-height) flex-row items-center justify-between pl-20 pr-2">
          <div className="flex items-center gap-1.5">
            <BatonMark className="size-4 shrink-0 text-foreground" aria-hidden />
            <span className="text-sm font-medium tracking-tight text-sidebar-foreground">
              {t('brandName')}
            </span>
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
        <SidebarUtilityFooter />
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
              projects={projects}
              headerLeadingSlot={!shell.model.sidebarOpen ? <SidebarTrigger /> : undefined}
              onAddProject={handleAddProject}
              onNewInProject={handleNewInProject}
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
