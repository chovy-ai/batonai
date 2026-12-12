import { useService } from '@batonai/bedrock/di/react';
import {
  SessionComposer,
  type SessionComposerSubmitPayload,
  SessionEntryView,
  SessionQueueView,
  SessionTimeline,
} from '@batonai/session-base/views';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, ConversationHeader, ImageLightbox } from '@batonai/ui/components';
import { Bot } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { ConversationContextStrip } from './conversation-context-strip';
import { ConversationDetailsView } from './conversation-details-view';
import { conversationMessages } from './conversation-i18n';
import { ConversationModelControls } from './conversation-model-controls';

export interface ConversationPageProps {
  readonly conversationId?: string;
  readonly draftId?: string;
  readonly detailsOpen: boolean;
  readonly rightPanelOpen: boolean;
  readonly headerLeadingSlot?: ReactNode;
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
  headerLeadingSlot,
  onToggleDetails,
  onToggleRightPanel,
  onOpenSubtasksPanel,
  onNavigateConversation,
}: ConversationPageProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const [previewImage, setPreviewImage] = useState<{ src: string; alt?: string } | undefined>(
    undefined,
  );
  const { model } = conversation;

  useEffect(() => {
    if (conversationId) {
      void conversation.openConversation(conversationId);
    } else {
      void conversation.openDraft(draftId ?? 'default');
    }
  }, [conversation, conversationId, draftId]);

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

  const handleRename = usePersistCallback((title: string) => {
    void conversation.rename(title);
  });

  const handleFork = usePersistCallback(() => {
    void conversation.fork().then((forked) => {
      if (forked) {
        onNavigateConversation(forked.conversationId);
      }
    });
  });

  const handleCompact = usePersistCallback(() => {
    void conversation.compact();
  });

  const handleSubmitDraft = usePersistCallback((payload: SessionComposerSubmitPayload) => {
    void conversation.submitDraft(payload).then((created) => {
      if (created) {
        onNavigateConversation(created.conversationId);
      }
    });
  });

  const handlePreviewImage = usePersistCallback((src: string, alt?: string) => {
    setPreviewImage({ src, alt });
  });

  const handleClosePreview = usePersistCallback(() => {
    setPreviewImage(undefined);
  });

  const sessionKey = model.sessionKey;
  const renderEntry = useMemo(
    () => (entry: Parameters<typeof SessionEntryView>[0]['entry'], highlighted: boolean) => {
      if (!sessionKey) {
        return null;
      }
      return (
        <SessionEntryView
          key={entry.id}
          sessionKey={sessionKey}
          entry={entry}
          highlighted={highlighted}
          onPreviewImage={handlePreviewImage}
          onInspectSubagent={onOpenSubtasksPanel}
        />
      );
    },
    [onOpenSubtasksPanel, sessionKey],
  );

  const isConversation = model.mode === 'conversation' && Boolean(sessionKey);
  const projectBasename = model.cwd ? model.cwd.split(/[\\/]/).filter(Boolean).pop() : undefined;
  const heroHeading = projectBasename
    ? t('welcomeTitleInProject', { project: projectBasename })
    : t('welcomeTitle');

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <ConversationHeader
        title={model.summary?.title ?? ''}
        showTitle={isConversation}
        canMutate={isConversation}
        detailsOpen={detailsOpen}
        rightPanelOpen={rightPanelOpen}
        leadingSlot={headerLeadingSlot}
        labels={headerLabels}
        onRename={handleRename}
        onFork={handleFork}
        onCompact={handleCompact}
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
              <SessionTimeline sessionKey={sessionKey} renderEntry={renderEntry} />
              <div className="shrink-0 px-4 pb-3">
                <SessionQueueView sessionKey={sessionKey} />
                <SessionComposer
                  sessionKey={sessionKey}
                  cwd={model.cwd}
                  leadingControls={<ConversationModelControls />}
                  contextStrip={<ConversationContextStrip />}
                />
              </div>
            </>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 pb-16">
              <h1 className="mb-5 w-full max-w-(--baton-chat-content-max-width) text-center text-2xl font-normal tracking-tight text-foreground sm:text-3xl">
                {heroHeading}
              </h1>
              {sessionKey ? (
                <SessionComposer
                  sessionKey={sessionKey}
                  cwd={model.cwd}
                  leadingControls={<ConversationModelControls />}
                  contextStrip={<ConversationContextStrip />}
                  onSubmitOverride={handleSubmitDraft}
                />
              ) : null}
            </div>
          )}
        </div>

        {detailsOpen && isConversation ? (
          <ConversationDetailsView onOpenSubtasks={onOpenSubtasksPanel} />
        ) : null}
      </div>

      <ImageLightbox src={previewImage?.src} alt={previewImage?.alt} onClose={handleClosePreview} />
    </div>
  );
});
