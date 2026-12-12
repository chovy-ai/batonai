import { useService } from '@batonai/bedrock/di/react';
import {
  SessionComposer,
  type SessionComposerProps,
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
  readonly composerPreferences?: SessionComposerProps['composerPreferences'];
  readonly headerLeadingSlot?: ReactNode;
  readonly onAddProject?: () => void;
  readonly onNewInProject?: (projectId?: string) => void;
  readonly onToggleDetails: () => void;
  readonly onToggleRightPanel: () => void;
  readonly onOpenSubtasksPanel: () => void;
  readonly onNavigateConversation: (conversationId: string) => void;
}

export const ConversationPage = observer(function ConversationPage(props: ConversationPageProps) {
  const { projects = EMPTY_PROJECTS, onAddProject, onNewInProject, onOpenSubtasksPanel } = props;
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
  const activeProject = projects.find((item) => item.path === model.cwd);
  const actions = useConversationPageActions({
    conversation,
    conversationId: props.conversationId,
    draftId: props.draftId,
    activeProject,
    rightPanelOpen: props.rightPanelOpen,
    onAddProject,
    onNewInProject,
    onToggleRightPanel: props.onToggleRightPanel,
    onNavigateConversation: props.onNavigateConversation,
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
        detailsOpen={props.detailsOpen}
        rightPanelOpen={props.rightPanelOpen}
        leadingSlot={props.headerLeadingSlot}
        labels={headerLabels}
        onNewInProject={onNewInProject ? actions.handleNewInProject : undefined}
        onRename={actions.handleRename}
        onFork={actions.handleFork}
        onCompact={actions.handleCompact}
        onToggleDetails={props.onToggleDetails}
        onToggleRightPanel={props.onToggleRightPanel}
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
                <SessionQueueView
                  sessionKey={sessionKey}
                  onPreviewImage={actions.handlePreviewImage}
                />
                <SessionComposer
                  sessionKey={sessionKey}
                  cwd={model.cwd}
                  composerPreferences={props.composerPreferences}
                  citationAnchor={actions.citationAnchor}
                  onJumpToCitation={actions.handleJumpToCitation}
                  onPreviewImage={actions.handlePreviewImage}
                  leadingControls={<ConversationModelControls />}
                  contextStrip={
                    <ConversationContextStrip
                      projects={projects}
                      onAddProject={onAddProject ? actions.handleAddProject : undefined}
                    />
                  }
                />
              </div>
            </>
          ) : (
            <ConversationDraftHero
              sessionKey={sessionKey}
              projects={projects}
              composerPreferences={props.composerPreferences}
              onAddProject={actions.handleAddProject}
              onPreviewImage={actions.handlePreviewImage}
              onSubmitDraft={actions.handleSubmitDraft}
            />
          )}
        </div>
        {props.detailsOpen && isConversation ? (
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
