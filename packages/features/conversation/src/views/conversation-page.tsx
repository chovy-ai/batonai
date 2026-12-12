import { useService } from '@batonai/bedrock/di/react';
import {
  SessionComposer,
  SessionEntryView,
  SessionQueueView,
  SessionTimeline,
} from '@batonai/session-base/views';
import { useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationHeader,
  type DraftHeroProjectOption,
  ImageLightbox,
} from '@batonai/ui/components';
import { Bot } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useMemo } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { ConversationContextStrip } from './conversation-context-strip';
import { ConversationDetailsView } from './conversation-details-view';
import { ConversationDraftHero } from './conversation-draft-hero';
import { conversationMessages } from './conversation-i18n';
import { ConversationModelControls } from './conversation-model-controls';
import { useConversationPageActions } from './use-conversation-page-actions';

const EMPTY_PROJECTS: readonly DraftHeroProjectOption[] = [];

export interface ConversationPageProps {
  readonly conversationId?: string;
  readonly draftId?: string;
  readonly detailsOpen: boolean;
  readonly rightPanelOpen: boolean;
  readonly projects?: readonly DraftHeroProjectOption[];
  readonly headerLeadingSlot?: ReactNode;
  readonly onAddProject?: () => void;
  readonly onNewInProject?: (projectId?: string) => void;
  readonly onToggleDetails: () => void;
  readonly onToggleRightPanel: () => void;
  readonly onOpenSubtasksPanel: () => void;
  readonly onNavigateConversation: (conversationId: string) => void;
}

export const ConversationPage = observer(function ConversationPage({
  conversationId,
  draftId,
  detailsOpen,
  rightPanelOpen,
  projects = EMPTY_PROJECTS,
  headerLeadingSlot,
  onAddProject,
  onNewInProject,
  onToggleDetails,
  onToggleRightPanel,
  onOpenSubtasksPanel,
  onNavigateConversation,
}: ConversationPageProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const { model } = conversation;

  const headerLabels = useMemo(
    () => ({
      untitled: t('untitled'),
      actions: t('actions'),
      rename: t('rename'),
      fork: t('fork'),
      compact: t('compact'),
      toggleDetails: t('toggleDetails'),
      toggleRightPanel: t('toggleRightPanel'),
    }),
    [t],
  );
  const activeProject = useMemo(
    () => projects.find((item) => item.path === model.cwd),
    [model.cwd, projects],
  );

  const actions = useConversationPageActions({
    conversation,
    conversationId,
    draftId,
    activeProject,
    rightPanelOpen,
    onAddProject,
    onNewInProject,
    onToggleRightPanel,
    onNavigateConversation,
  });

  const sessionKey = model.sessionKey;
  const renderEntry = useMemo(
    () =>
      (
        entry: Parameters<typeof SessionEntryView>[0]['entry'],
        highlighted: boolean,
        isLatest: boolean,
      ) =>
        sessionKey ? (
          <SessionEntryView
            key={entry.id}
            sessionKey={sessionKey}
            entry={entry}
            highlighted={highlighted}
            isLatest={isLatest}
            onOpenLink={actions.handleOpenLink}
            onPreviewImage={actions.handlePreviewImage}
            onInspectSubagent={onOpenSubtasksPanel}
            onForkTurn={actions.handleFork}
            onJumpToCitation={actions.handleJumpToCitation}
          />
        ) : null,
    [
      actions.handleFork,
      actions.handleJumpToCitation,
      actions.handleOpenLink,
      actions.handlePreviewImage,
      onOpenSubtasksPanel,
      sessionKey,
    ],
  );

  const isConversation = model.mode === 'conversation' && Boolean(sessionKey);
  const breadcrumbProject = activeProject?.title ?? model.cwd?.split(/[\\/]/).filter(Boolean).pop();

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <ConversationHeader
        projectTitle={isConversation ? breadcrumbProject : undefined}
        title={model.summary?.title ?? ''}
        showTitle={isConversation}
        canMutate={isConversation}
        detailsOpen={detailsOpen}
        rightPanelOpen={rightPanelOpen}
        leadingSlot={headerLeadingSlot}
        labels={headerLabels}
        onNewInProject={onNewInProject ? actions.handleNewInProject : undefined}
        onRename={actions.handleRename}
        onFork={actions.handleFork}
        onCompact={actions.handleCompact}
        onToggleDetails={onToggleDetails}
        onToggleRightPanel={onToggleRightPanel}
      />

      {model.waitingSubtasks.length > 0 ? (
        <div className="flex items-center justify-between gap-2 border-b border-warning/30 bg-warning/10 px-4 py-1.5 text-xs text-foreground">
          <div className="flex items-center gap-2">
            <Bot className="size-3.5 text-warning" aria-hidden />
            <span>{t('waitingSubtasksBanner', { count: model.waitingSubtasks.length })}</span>
          </div>
          <Button variant="outline" size="xs" onClick={onOpenSubtasksPanel}>
            {t('inspectWaitingSubtasks')}
          </Button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {isConversation && sessionKey ? (
            <>
              <SessionTimeline
                sessionKey={sessionKey}
                renderEntry={renderEntry}
                jumpToCitationRef={actions.jumpToCitationRef}
                onCiteSelection={actions.handleCiteSelection}
              />
              <div className="shrink-0 px-4 pb-3">
                <SessionQueueView sessionKey={sessionKey} />
                <SessionComposer
                  sessionKey={sessionKey}
                  cwd={model.cwd}
                  citationAnchor={actions.citationAnchor}
                  onJumpToCitation={actions.handleJumpToCitation}
                  leadingControls={<ConversationModelControls />}
                  contextStrip={<ConversationContextStrip />}
                />
              </div>
            </>
          ) : (
            <ConversationDraftHero
              sessionKey={sessionKey}
              projects={projects}
              onAddProject={actions.handleAddProject}
              onSubmitDraft={actions.handleSubmitDraft}
            />
          )}
        </div>
        {detailsOpen && isConversation ? (
          <ConversationDetailsView onOpenSubtasks={onOpenSubtasksPanel} />
        ) : null}
      </div>

      <ImageLightbox
        images={actions.lightbox?.images}
        initialIndex={actions.lightbox?.index ?? 0}
        onClose={actions.handleClosePreview}
      />
    </div>
  );
});
