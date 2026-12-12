import { ConversationPage } from '@batonai/feature-conversation/views';
import { ConversationSidebar } from '@batonai/feature-conversation-list/views';
import { cn, formatShortcut, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AnchoredToastProvider,
  Button,
  SharedTooltipProvider,
  SharedTooltipTrigger,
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
import { MemoryRouter, useMatch } from 'react-router';
import { desktopMessages } from '../../desktop-i18n';
import { CommandPaletteHost } from './command-palette-host';
import { RightPanelHost } from './right-panel-host';
import { SidebarUtilityFooter } from './sidebar-utility-footer';
import { useAppShellState } from './use-app-shell-state';

const INITIAL_ENTRIES = ['/'];

const ShellContent = observer(function ShellContent() {
  const {
    shell,
    conversationList,
    navigate,
    historyNav,
    isFullscreen,
    isCompact,
    isMac,
    goBack,
    goForward,
    shortcuts,
  } = useAppShellState();
  const t = useTranslator(desktopMessages);
  const conversationMatch = useMatch('/c/:conversationId');
  const draftMatch = useMatch('/draft/:draftId');
  const activeConversationId = conversationMatch?.params.conversationId;
  const activeDraftId = draftMatch?.params.draftId;

  useEffect(() => {
    const scopeKey = activeConversationId
      ? `c:${activeConversationId}`
      : activeDraftId
        ? `draft:${activeDraftId}`
        : 'global';
    shell.setActiveScope(scopeKey);
  }, [activeConversationId, activeDraftId, shell]);

  const projects = useMemo(
    () =>
      conversationList.model.visibleProjects.map((project) => ({
        id: project.id,
        title: project.title,
        path: project.path,
      })),
    [conversationList.model.visibleProjects],
  );

  const handleSidebarOpenChange = usePersistCallback((open: boolean) => shell.setSidebarOpen(open));
  const handleSidebarWidthChange = usePersistCallback((width: number) =>
    shell.setSidebarWidth(width),
  );
  const handleToggleDetails = usePersistCallback(() => shell.toggleDetailsPanel());
  const handleToggleRightPanel = usePersistCallback(() => shell.toggleRightPanel());
  const handleOpenSubtasksPanel = usePersistCallback(() =>
    shell.openSurface({ id: 'subtasks', kind: 'subtasks' }),
  );
  const handleOpenConversation = usePersistCallback((id: string) => void navigate(`/c/${id}`));
  const handleOpenDraft = usePersistCallback(
    (draftId: string) => void navigate(`/draft/${draftId}`),
  );
  const handleAddProject = usePersistCallback(() => void conversationList.addProject());
  const handleNewInProject = usePersistCallback(
    (projectId?: string) =>
      void navigate(`/draft/${conversationList.createDraft(projectId).draftId}`),
  );
  const handleRenameHandled = usePersistCallback(() => shell.requestRenameConversation(undefined));

  const backTooltip = t('navBackTooltip', { shortcut: formatShortcut(['Mod', '[']) });
  const forwardTooltip = t('navForwardTooltip', { shortcut: formatShortcut(['Mod', ']']) });
  const sidebarTooltip = t('toggleSidebarTooltip', { shortcut: formatShortcut(['Mod', 'b']) });
  const hideMainChatForMaximize =
    shell.model.rightPanelOpen && shell.model.rightPanelMaximized && !isCompact;
  const showTrafficLightInset = isMac && !isFullscreen && !shell.model.sidebarOpen;

  return (
    <SidebarProvider
      open={shell.model.sidebarOpen}
      onOpenChange={handleSidebarOpenChange}
      width={shell.model.sidebarWidth}
      onWidthChange={handleSidebarWidthChange}
      controlsLeftInset={isMac && !isFullscreen ? '76px' : undefined}
      shortcuts={shortcuts}
    >
      <SidebarTrigger floating tooltipLabel={sidebarTooltip} />
      <Sidebar>
        <SidebarHeader withControlsInset>
          <div className="flex min-w-0 items-center gap-1.5">
            <BatonMark className="size-4 shrink-0 text-foreground" aria-hidden />
            <span className="truncate text-sm font-medium tracking-tight text-sidebar-foreground">
              {t('brandName')}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <SharedTooltipTrigger label={backTooltip} side="bottom">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('navBack')}
                disabled={!historyNav.canBack}
                onClick={goBack}
              >
                <ArrowLeft className="size-3.5" />
              </Button>
            </SharedTooltipTrigger>
            <SharedTooltipTrigger label={forwardTooltip} side="bottom">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('navForward')}
                disabled={!historyNav.canForward}
                onClick={goForward}
              >
                <ArrowRight className="size-3.5" />
              </Button>
            </SharedTooltipTrigger>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <ConversationSidebar
            showJumpHints={shell.model.jumpHintsVisible}
            renameRequestId={shell.model.renamingConversationId}
            onRenameRequestHandled={handleRenameHandled}
            onOpenConversation={handleOpenConversation}
            onOpenDraft={handleOpenDraft}
          />
        </SidebarContent>
        <SidebarUtilityFooter />
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div
            className={cn(
              'flex min-h-0 min-w-0 flex-1 flex-col',
              hideMainChatForMaximize && 'hidden',
            )}
          >
            <ConversationPage
              conversationId={activeConversationId}
              draftId={activeDraftId}
              detailsOpen={shell.model.detailsPanelOpen}
              rightPanelOpen={shell.model.rightPanelOpen}
              projects={projects}
              onAddProject={handleAddProject}
              onNewInProject={handleNewInProject}
              onToggleDetails={handleToggleDetails}
              onToggleRightPanel={handleToggleRightPanel}
              onOpenSubtasksPanel={handleOpenSubtasksPanel}
              onNavigateConversation={handleOpenConversation}
            />
          </div>
          <RightPanelHost
            showTrafficLightInset={showTrafficLightInset}
            onNavigateConversation={handleOpenConversation}
          />
        </div>
      </SidebarInset>
      <CommandPaletteHost />
    </SidebarProvider>
  );
});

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
