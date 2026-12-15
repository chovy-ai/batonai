import { useService } from '@batonai/bedrock/di/react';
import { cn, usePersistCallback } from '@batonai/ui';
import {
  Button,
  ConversationHeader,
  type DraftHeroProjectOption,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  ImageLightbox,
  SystemEventRow,
  ThreadNowRow,
} from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IConversationService } from '../conversation';
import { ConversationContextStrip } from './conversation-context-strip';
import { ConversationDetailsView } from './conversation-details-view';
import { ConversationDraftHero } from './conversation-draft-hero';
import { ConversationModelControls } from './conversation-model-controls';
import { SessionComposer } from './session-composer';
import { SessionEntryView } from './session-entry-view';
import { SessionQueueView } from './session-queue-view';
import { SessionTimeline } from './session-timeline';
import {
  type ConversationPageProps,
  useConversationPageActions,
} from './use-conversation-page-actions';

export type { ConversationPageProps };

const EMPTY_PROJECTS: readonly DraftHeroProjectOption[] = [];

type PageActions = ReturnType<typeof useConversationPageActions>;

function renderNoProjectsHero(actions: PageActions) {
  return (
    <Empty size="hero" className="flex-1">
      <div className="w-full max-w-lg px-8 py-12">
        <EmptyHeader className="max-w-none">
          <EmptyTitle>{actions.t('noProjectsTitle')}</EmptyTitle>
          <EmptyDescription>{actions.t('noProjectsDescription')}</EmptyDescription>
          <div className="mt-6 flex justify-center gap-2">
            <Button size="sm" onClick={actions.handleAddProject}>
              <Plus className="size-4" />
              {actions.t('noProjectsAddAction')}
            </Button>
          </div>
        </EmptyHeader>
      </div>
    </Empty>
  );
}

function renderComposerDock(
  props: ConversationPageProps,
  model: IConversationService['model'],
  isConversation: boolean,
  actions: PageActions,
) {
  const projects = props.projects ?? EMPTY_PROJECTS;
  const sessionKey = model.sessionKey;
  return (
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
      <div ref={actions.composerAnchorRef}>
        {sessionKey ? (
          <SessionComposer
            composerKey={sessionKey}
            cwd={model.cwd}
            canSteer={model.provider !== 'antigravity'}
            composerPreferences={props.composerPreferences ?? model.composerPreferences}
            attachedDrawers={
              isConversation ? (
                <SessionQueueView
                  sessionKey={sessionKey}
                  embedded
                  onPreviewImage={actions.handlePreviewImage}
                  onPreviewGallery={actions.handlePreviewGallery}
                />
              ) : undefined
            }
            citationAnchor={isConversation ? actions.citationAnchor : undefined}
            onJumpToCitation={actions.handleJumpToCitation}
            onPreviewImage={actions.handlePreviewImage}
            onPreviewGallery={actions.handlePreviewGallery}
            leadingControls={<ConversationModelControls />}
            contextStrip={
              <ConversationContextStrip
                projects={projects}
                onAddProject={props.onAddProject ? actions.handleAddProject : undefined}
              />
            }
            onSubmitOverride={isConversation ? undefined : actions.handleSubmitDraft}
          />
        ) : null}
      </div>
    </div>
  );
}

export const ConversationPage = observer(function ConversationPage(props: ConversationPageProps) {
  const projects = props.projects ?? EMPTY_PROJECTS;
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

  const renderEntry = usePersistCallback(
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
          subtasks={model.subtasks}
          toolCallVisibility={props.toolCallVisibility}
          onOpenLink={actions.handleOpenLink}
          onOpenDiff={actions.handleOpenDiff}
          onLoadChangeDiff={actions.handleLoadChangeDiff}
          onPreviewImage={actions.handlePreviewImage}
          onPreviewGallery={actions.handlePreviewGallery}
          onInspectSubagent={actions.handleInspectSubagent}
          onForkTurn={actions.handleFork}
          onJumpToCitation={actions.handleJumpToCitation}
          resolveWorkspaceImage={actions.resolveWorkspaceImage}
        />
      ) : null,
  );

  const timelineHeaderSlot = actions.lineageProps ? (
    <SystemEventRow {...actions.lineageProps} />
  ) : undefined;
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div ref={actions.headerAnchorRef} className="shrink-0">
        <ConversationHeader {...actions.headerProps} />
      </div>
      <div
        ref={actions.detailsContainerRef}
        data-workspace-area="chat"
        className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      >
        {actions.isNoProjectsState ? (
          renderNoProjectsHero(actions)
        ) : (
          <>
            {isConversation && sessionKey ? (
              <SessionTimeline
                sessionKey={sessionKey}
                renderEntry={renderEntry}
                headerSlot={timelineHeaderSlot}
                footerSlot={<ThreadNowRow {...actions.threadNowProps} />}
                topFadeEnabled
                jumpToCitationRef={actions.jumpToCitationRef}
                onCiteSelection={actions.handleCiteSelection}
              />
            ) : (
              <div className="min-h-0 flex-1" />
            )}
            {renderComposerDock(props, model, isConversation, actions)}
            {!isConversation ? <div className="min-h-0 flex-1" /> : null}
            <ConversationDetailsView {...actions.detailsProps} />
          </>
        )}
      </div>
      <ImageLightbox
        images={actions.lightbox?.images}
        initialIndex={actions.lightbox?.index ?? 0}
        onClose={actions.handleClosePreview}
      />
    </div>
  );
});
