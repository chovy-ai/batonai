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
import { Trash2, X } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useState } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { conversationMessages } from './conversation-i18n';

export interface EmbeddedThreadViewProps {
  readonly targetId: string;
  readonly threadKind: 'subtask' | 'side-chat';
  readonly ownerKind?: 'agentconversation' | 'agent';
  readonly title: string;
  readonly onClose: () => void;
  readonly onDeleted?: () => void;
}

export const EmbeddedThreadView = observer(function EmbeddedThreadView({
  targetId,
  threadKind,
  ownerKind = 'agentconversation',
  title,
  onClose,
  onDeleted,
}: EmbeddedThreadViewProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const [sessionKey, setSessionKey] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  const isSideChat = threadKind === 'side-chat';

  useEffect(() => {
    if (ownerKind === 'agent') {
      setLoading(false);
      setSessionKey(undefined);
      return;
    }
    let active = true;
    setLoading(true);
    setError(undefined);
    void conversation
      .openEmbeddedSession(targetId)
      .then((key) => {
        if (active) {
          setSessionKey(key);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : String(err));
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [conversation, ownerKind, targetId]);

  const handleAddToChat = usePersistCallback(() => {
    conversation.addSideChatToMainDraft(targetId, title);
  });

  const handleDelete = usePersistCallback(() => {
    if (deleting) {
      return;
    }
    setDeleting(true);
    void conversation
      .deleteSideConversation(targetId)
      .then(() => {
        onDeleted?.();
        onClose();
      })
      .finally(() => {
        setDeleting(false);
      });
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
          />
        ) : null,
    [sessionKey],
  );

  return (
    <div data-slot="embedded-thread-view" className="flex h-full min-h-0 flex-col bg-background">
      {isSideChat ? (
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border pr-1 pl-3">
          <h2 className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">{title}</h2>
          <SharedTooltipTrigger label={t('sideChatAddToChatTooltip')} side="bottom">
            <Button variant="ghost" size="xs" onClick={handleAddToChat}>
              {t('sideChatAddToChat')}
            </Button>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger label={t('sideChatDelete')} side="bottom">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={deleting}
              aria-label={t('sideChatDelete')}
              onClick={handleDelete}
            >
              <Trash2 className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger label={t('sideChatClose')} side="bottom">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={t('sideChatClose')}
              onClick={onClose}
            >
              <X className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
        </div>
      ) : null}

      {ownerKind === 'agent' ? (
        <Empty className="h-full">
          <EmptyTitle>{title}</EmptyTitle>
          <EmptyDescription>{t('embeddedUnavailable')}</EmptyDescription>
        </Empty>
      ) : loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
          <Spinner className="size-4" />
          <span>{t('embeddedLoading')}</span>
        </div>
      ) : error ? (
        <div className="p-4 text-xs text-destructive-foreground">{error}</div>
      ) : sessionKey ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <SessionTimeline
            sessionKey={sessionKey}
            renderEntry={renderEntry}
            enableFindShortcut={false}
          />
          <div className="shrink-0 px-3 pb-3">
            <SessionComposer
              sessionKey={sessionKey}
              cwd={conversation.model.cwd}
              composerPreferences={conversation.model.composerPreferences}
              attachedDrawers={<SessionQueueView sessionKey={sessionKey} embedded />}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
});
