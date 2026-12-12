import { useService } from '@batonai/bedrock/di/react';
import {
  SessionComposer,
  SessionEntryView,
  SessionQueueView,
  SessionTimeline,
} from '@batonai/session-base/views';
import { cn } from '@batonai/ui';
import {
  Button,
  ConversationHeader,
  type DraftHeroProjectOption,
  ImageLightbox,
} from '@batonai/ui/components';
import { Bot } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { ConversationContextStrip } from './conversation-context-strip';
import { ConversationDetailsView } from './conversation-details-view';
import { ConversationDraftHero } from './conversation-draft-hero';
import { ConversationModelControls } from './conversation-model-controls';
import {
  type ConversationPageProps,
  useConversationPageActions,
} from './use-conversation-page-actions';

export type { ConversationPageProps };

const EMPTY_PROJECTS: readonly DraftHeroProjectOption[] = [];

function renderWaitingBanner(count: number, label: string, action: string, onClick: () => void) {
  if (count === 0) {
    return null;
  }
  return (
    <div className="flex items-center justify-between gap-2 border-b border-warning/30 bg-warning/10 px-4 py-1.5 text-xs text-foreground">
      <div className="flex items-center gap-2">
        <Bot className="size-3.5 text-warning" aria-hidden />
        <span>{label}</span>
      </div>
      <Button variant="outline" size="xs" onClick={onClick}>
        {action}
      </Button>
    </div>
  );
}

export const ConversationPage = observer(function ConversationPage(props: ConversationPageProps) {
  const { projects = EMPTY_PROJECTS, onAddProject, onOpenSubtasksPanel } = props;
  const conversation = useService(IConversationService);
  const { model } = conversation;
  const sessionKey = model.sessionKey;
  const isConversation = model.mode === 'conversation' && Boolean(sessionKey);
  const activeProject = projects.find((item) => item.path === model.cwd) ?? projects[0];
  const actions = useConversationPageActions({
    conversation,
    pageProps: props,
    isDraftHeroState: !isConversation,
    activeProject,
  });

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

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <ConversationHeader {...actions.headerProps} />
      {renderWaitingBanner(
        model.waitingSubtasks.length,
        actions.t('waitingSubtasksBanner', { count: model.waitingSubtasks.length }),
        actions.t('inspectWaitingSubtasks'),
        onOpenSubtasksPanel,
      )}
      <div
        ref={actions.detailsContainerRef}
        data-workspace-area="chat"
        className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        {isConversation && sessionKey ? (
          <SessionTimeline
            sessionKey={sessionKey}
            renderEntry={renderEntry}
            jumpToCitationRef={actions.jumpToCitationRef}
            onCiteSelection={actions.handleCiteSelection}
          />
        ) : (
          <div className="min-h-0 flex-1" />
        )}
        <div
          ref={actions.transitionGroupRef}
          className={cn('relative shrink-0 px-4', isConversation ? 'pb-3' : 'pb-4')}
        >
          {!isConversation ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-full px-4 pb-4">
              <ConversationDraftHero
                projects={projects}
                onAddProject={actions.handleAddProject}
                onTogglePinProject={props.onTogglePinProject}
              />
            </div>
          ) : null}
          {isConversation && sessionKey ? (
            <SessionQueueView sessionKey={sessionKey} onPreviewImage={actions.handlePreviewImage} />
          ) : null}
          <div ref={actions.composerAnchorRef}>
            {sessionKey ? (
              <SessionComposer
                sessionKey={sessionKey}
                cwd={model.cwd}
                composerPreferences={props.composerPreferences}
                citationAnchor={isConversation ? actions.citationAnchor : undefined}
                onJumpToCitation={actions.handleJumpToCitation}
                onPreviewImage={actions.handlePreviewImage}
                leadingControls={<ConversationModelControls />}
                contextStrip={
                  <ConversationContextStrip
                    projects={projects}
                    onAddProject={onAddProject ? actions.handleAddProject : undefined}
                  />
                }
                onSubmitOverride={isConversation ? undefined : actions.handleSubmitDraft}
              />
            ) : null}
          </div>
        </div>
        {!isConversation ? <div className="min-h-0 flex-1" /> : null}
        <ConversationDetailsView {...actions.detailsProps} />
      </div>
      <ImageLightbox
        images={actions.lightbox?.images}
        initialIndex={actions.lightbox?.index ?? 0}
        onClose={actions.handleClosePreview}
      />
    </div>
  );
});
