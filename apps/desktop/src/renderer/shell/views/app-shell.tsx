import { ConversationPage } from '@batonai/feature-conversation/views';
import { ConversationSidebar } from '@batonai/feature-conversation-list/views';
import { cn, formatShortcut, useTranslator } from '@batonai/ui';
import {
  AnchoredToastProvider,
  Button,
  ImageLightbox,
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
import { MemoryRouter, useMatch } from 'react-router';
import { desktopMessages } from '../../desktop-i18n';
import { CommandPaletteHost } from './command-palette-host';
import { PullRequestsRoute } from './pull-requests-route';
import { RightPanelHost } from './right-panel-host';
import { SidebarUtilityFooter } from './sidebar-utility-footer';
import { useAppShellState } from './use-app-shell-state';

const INITIAL_ENTRIES = ['/'];

const ShellContent = observer(function ShellContent() {
  const t = useTranslator(desktopMessages);
  const state = useAppShellState(t('untitledConversation'));
  const isPullRequestsRoute = Boolean(useMatch('/pulls'));
  const { shell, historyNav, isFullscreen, isCompact, isMac, activeConversationId } = state;

  const hideMainChat = shell.model.rightPanelOpen && shell.model.rightPanelMaximized && !isCompact;
  const showTrafficLightInset = isMac && !isFullscreen && !shell.model.sidebarOpen;

  return (
    <SidebarProvider
      open={shell.model.sidebarOpen}
      onOpenChange={state.setSidebarOpen}
      width={shell.model.sidebarWidth}
      onWidthChange={state.setSidebarWidth}
      controlsLeftInset={isMac && !isFullscreen ? '76px' : undefined}
      shortcuts={state.shortcuts}
    >
      <SidebarTrigger
        floating
        tooltipLabel={t('toggleSidebarTooltip', { shortcut: formatShortcut(['Mod', 'b']) })}
      />
      <Sidebar>
        <SidebarHeader withControlsInset>
          <div className="flex min-w-0 items-center gap-1.5">
            <BatonMark className="size-4 shrink-0 text-foreground" aria-hidden />
            <span className="truncate text-sm font-medium tracking-tight text-sidebar-foreground">
              {t('brandName')}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <SharedTooltipTrigger
              label={t('navBackTooltip', { shortcut: formatShortcut(['Mod', '[']) })}
              side="bottom"
            >
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('navBack')}
                disabled={!historyNav.canBack}
                onClick={state.goBack}
              >
                <ArrowLeft className="size-3.5" />
              </Button>
            </SharedTooltipTrigger>
            <SharedTooltipTrigger
              label={t('navForwardTooltip', { shortcut: formatShortcut(['Mod', ']']) })}
              side="bottom"
            >
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('navForward')}
                disabled={!historyNav.canForward}
                onClick={state.goForward}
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
            onRenameRequestHandled={state.renameHandled}
            onOpenConversation={state.openConversation}
            onOpenDraft={state.openDraft}
            onActiveTargetRemoved={state.navigateHome}
          />
        </SidebarContent>
        <SidebarUtilityFooter />
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {isPullRequestsRoute ? (
            <PullRequestsRoute isCompact={isCompact} />
          ) : (
            <>
              <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col', hideMainChat && 'hidden')}>
                <ConversationPage
                  conversationId={activeConversationId}
                  draftId={state.activeDraftId}
                  draftCwd={state.activeDraftCwd}
                  activeSummary={state.activeSummary}
                  detailsOpen={shell.model.detailsPanelOpen}
                  rightPanelOpen={shell.model.rightPanelOpen}
                  rightPanelMaximized={shell.model.rightPanelMaximized}
                  projects={state.projects}
                  parentConversation={state.lineage.parentConversation}
                  relatedConversations={state.lineage.relatedConversations}
                  todos={state.todos}
                  detailsVisibleSections={state.detailsVisibleSections}
                  onAddProject={state.addProject}
                  onTogglePinProject={state.togglePinProject}
                  onNewInProject={state.newInProject}
                  onDraftSubmitted={state.handleDraftSubmitted}
                  onTogglePinConversation={activeConversationId ? state.toggleActivePin : undefined}
                  onToggleArchiveConversation={
                    activeConversationId ? state.toggleActiveArchive : undefined
                  }
                  onDeleteConversation={
                    activeConversationId ? state.deleteActiveConversation : undefined
                  }
                  onToggleDetails={state.toggleDetails}
                  onSetDetailsOpen={state.setDetailsOpen}
                  onToggleRightPanel={state.toggleRightPanel}
                  onToggleRightPanelMaximized={state.toggleRightPanelMaximized}
                  onOpenSubtasksPanel={state.openSubtasksPanel}
                  onOpenSubtask={state.openSubtask}
                  onOpenSideChat={state.openSideChat}
                  onOpenInEditor={state.openInEditor}
                  onOpenFile={state.openFile}
                  onOpenDiff={state.openDiff}
                  onOpenResource={state.openResource}
                  onToggleDetailsSection={state.toggleDetailsSection}
                  onNavigateConversation={state.openConversation}
                />
              </div>
              <RightPanelHost
                showTrafficLightInset={showTrafficLightInset}
                diffTargetPath={state.diffTargetPath}
                onNavigateConversation={state.openConversation}
              />
            </>
          )}
        </div>
      </SidebarInset>
      <CommandPaletteHost />
      <ImageLightbox
        images={state.resourceLightboxImages}
        initialIndex={0}
        onClose={state.closeResourceLightbox}
      />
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
