import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Alert, Button, Collapsible } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type DragEvent, type RefObject, useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationQueueItem } from './conversation-queue-item';

interface ConversationQueueProps {
  readonly conversationId: string;
  readonly editorRef: RefObject<HTMLTextAreaElement | null>;
  readonly onTransfer?: (submissionId: string, revision: number) => void;
}

export const ConversationQueue = observer(function ConversationQueue({
  conversationId,
  editorRef,
  onTransfer,
}: ConversationQueueProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const resume = usePersistCallback(() => service.resumeQueue(conversationId));
  const pause = usePersistCallback(() => service.pauseQueue(conversationId));
  const drag = useRef<{ id: string; revision: number } | undefined>(undefined);
  const [dropTarget, setDropTarget] = useState<string>();
  const startDrag = usePersistCallback((event: DragEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.submissionId;
    if (id && conversation) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('application/x-batonai-queue-item', id);
      drag.current = { id, revision: conversation.queue.revision };
    }
  });
  const clearDrag = usePersistCallback(() => {
    drag.current = undefined;
    setDropTarget(undefined);
  });
  const dragOver = usePersistCallback((event: DragEvent<HTMLLIElement>) => {
    const target = event.currentTarget.dataset.submissionId;
    if (drag.current && target !== drag.current.id) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      setDropTarget(target);
    }
  });
  const drop = usePersistCallback((event: DragEvent<HTMLLIElement>) => {
    const target = event.currentTarget.dataset.submissionId;
    const source = drag.current;
    if (source && target) {
      event.preventDefault();
      service.moveQueued(conversationId, source.id, target, source.revision);
    }
    clearDrag();
  });
  const focusEditor = usePersistCallback(() => editorRef.current?.focus());
  if (!conversation || (!conversation.queue.paused && !conversation.queue.submissionIds.length)) {
    return null;
  }

  const { paused, submissionIds, prioritySubmissionId } = conversation.queue;
  const { queueErrorMessage } = conversation;
  const titleBase = prioritySubmissionId
    ? t('queueSwitching')
    : paused
      ? t('queuePaused')
      : t('queuePendingTitle');
  const countBadge =
    submissionIds.length > 0 ? (
      <span
        className={
          paused
            ? 'inline-flex h-4 min-w-5 shrink-0 items-center justify-center rounded-full bg-warning px-1.5 text-micro font-semibold text-warning-foreground tabular-nums'
            : 'inline-flex h-4 min-w-5 shrink-0 items-center justify-center rounded-full bg-secondary px-1.5 text-micro font-semibold text-muted-foreground tabular-nums'
        }
      >
        {submissionIds.length}
      </span>
    ) : undefined;
  return (
    <section aria-label={t('queueRegion')} className="grid min-w-0 gap-1.5">
      {queueErrorMessage && <Alert variant="destructive" title={queueErrorMessage} announce />}
      <Collapsible
        title={titleBase}
        summary={countBadge}
        appearance="tray"
        tone={paused ? 'warning' : 'default'}
        defaultOpen
        actions={
          <Button
            size="xs"
            variant={paused ? 'link' : 'subtle'}
            disabled={Boolean(prioritySubmissionId)}
            onClick={paused ? resume : pause}
          >
            {paused ? t('queueResume') : t('queuePause')}
          </Button>
        }
      >
        {submissionIds.length > 0 ? (
          <ul className="baton-scrollbar grid max-h-36 min-w-0 gap-0.5 overflow-auto">
            {submissionIds.map((id, index) => (
              <ConversationQueueItem
                key={id}
                id={id}
                conversationId={conversationId}
                revision={conversation.queue.revision}
                previousId={submissionIds[index - 1]}
                nextId={submissionIds[index + 1]}
                blocked={Boolean(prioritySubmissionId)}
                switching={prioritySubmissionId === id}
                dropTarget={dropTarget === id}
                onDragStart={startDrag}
                onDragEnd={clearDrag}
                onDragOver={dragOver}
                onDrop={drop}
                onEdit={focusEditor}
                onTransfer={onTransfer}
              />
            ))}
          </ul>
        ) : (
          <p className="px-2 py-1.5 text-caption text-muted-foreground">{t('queuePausedEmpty')}</p>
        )}
      </Collapsible>
    </section>
  );
});
