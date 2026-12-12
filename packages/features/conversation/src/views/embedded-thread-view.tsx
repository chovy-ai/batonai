import { useService } from '@batonai/bedrock/di/react';
import {
  SessionComposer,
  SessionEntryView,
  SessionQueueView,
  SessionTimeline,
} from '@batonai/session-base/views';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  Empty,
  EmptyDescription,
  EmptyTitle,
  SharedTooltipTrigger,
  Spinner,
} from '@batonai/ui/components';
import { ArrowLeft, ArrowUpRight, Bot, Trash2, X } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { conversationMessages } from './conversation-i18n';

export interface EmbeddedThreadViewProps {
  readonly targetId: string;
  readonly threadKind: 'subtask' | 'side-chat';
  readonly ownerKind?: 'agentconversation' | 'agent';
  readonly title: string;
  readonly status?: string;
  readonly onClose: () => void;
  readonly onBackToSubagents?: () => void;
  readonly onOpenInMainView?: () => void;
  readonly onDeleted?: () => void;
}

export const EmbeddedThreadView = observer(function EmbeddedThreadView(
  props: EmbeddedThreadViewProps,
) {
  const { targetId, threadKind, ownerKind = 'agentconversation', title, status, onClose } = props;
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const [state, setState] = useState<{ key?: string; loading: boolean; error?: string }>({
    loading: true,
  });
  const [deleting, setDeleting] = useState(false);
  const isSideChat = threadKind === 'side-chat';
  const isRunning = status === 'running' || status === 'queued' || status === 'in_progress';

  useEffect(() => {
    if (ownerKind === 'agent') {
      setState({ loading: false });
      return;
    }
    let active = true;
    setState({ loading: true });
    void conversation.openEmbeddedSession(targetId).then(
      (key) => active && setState({ key, loading: false }),
      (err) =>
        active &&
        setState({ loading: false, error: err instanceof Error ? err.message : String(err) }),
    );
    return () => {
      active = false;
    };
  }, [conversation, ownerKind, targetId]);

  const handleAdd = usePersistCallback(() => conversation.addSideChatToMainDraft(targetId, title));
  const handleDelete = usePersistCallback(() => {
    if (!deleting) {
      setDeleting(true);
      void conversation
        .deleteSideConversation(targetId)
        .then(() => {
          props.onDeleted?.();
          onClose();
        })
        .finally(() => setDeleting(false));
    }
  });
  const renderEntry = useMemo(
    () => (e: Parameters<typeof SessionEntryView>[0]['entry'], hi: boolean, latest: boolean) =>
      state.key ? (
        <SessionEntryView
          key={e.id}
          sessionKey={state.key}
          entry={e}
          highlighted={hi}
          isLatest={latest}
        />
      ) : null,
    [state.key],
  );

  const isUnavailable = ownerKind === 'agent';
  let body: ReactNode = null;
  if (isUnavailable) {
    body = (
      <Empty className="h-full">
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{t('embeddedUnavailable')}</EmptyDescription>
      </Empty>
    );
  } else if (state.loading || state.error) {
    body = state.loading ? (
      <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
        <Spinner className="size-4" />
        <span>{t('embeddedLoading')}</span>
      </div>
    ) : (
      <div role="alert" className="p-4 text-xs text-destructive-foreground">
        {state.error}
      </div>
    );
  } else if (state.key) {
    body = (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <SessionTimeline
          sessionKey={state.key}
          renderEntry={renderEntry}
          enableFindShortcut={false}
        />
        <div className="shrink-0 px-3 pb-3">
          <SessionComposer
            sessionKey={state.key}
            cwd={conversation.model.cwd}
            composerPreferences={conversation.model.composerPreferences}
            attachedDrawers={<SessionQueueView sessionKey={state.key} embedded />}
          />
        </div>
      </div>
    );
  }

  return (
    <div data-slot="embedded-thread-view" className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-border/60 bg-background pr-1.5 pl-2.5">
        {!isSideChat && props.onBackToSubagents ? (
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('subtasks')}
            onClick={props.onBackToSubagents}
          >
            <ArrowLeft className="size-3.5" aria-hidden />
          </Button>
        ) : null}
        {!isSideChat ? (
          isRunning ? (
            <Spinner className="size-3.5 shrink-0 text-info-foreground" />
          ) : (
            <Bot className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )
        ) : null}
        <h2 className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">{title}</h2>
        {!isSideChat && status ? (
          <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">{status}</span>
        ) : null}
        {isSideChat ? (
          <>
            <SharedTooltipTrigger label={t('sideChatAddToChatTooltip')} side="bottom">
              <Button variant="ghost" size="xs" onClick={handleAdd}>
                {t('sideChatAddToChat')}
              </Button>
            </SharedTooltipTrigger>
            <Button
              variant="ghost-muted"
              size="icon-xs"
              disabled={deleting}
              aria-label={t('sideChatDelete')}
              onClick={handleDelete}
            >
              <Trash2 className="size-3.5" aria-hidden />
            </Button>
          </>
        ) : props.onOpenInMainView ? (
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('lineageOpenParent')}
            onClick={props.onOpenInMainView}
          >
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Button>
        ) : null}
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={t('sideChatClose')}
          onClick={onClose}
        >
          <X className="size-3.5" aria-hidden />
        </Button>
      </div>
      {body}
    </div>
  );
});
