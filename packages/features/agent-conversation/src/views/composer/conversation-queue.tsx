import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ComposerEditorHandle } from '@batonai/ui/components';
import { Banner, ConversationQueueList, ConversationQueueStatus } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type DragEvent, type RefObject, useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationQueueItem } from './conversation-queue-item';

interface ConversationQueueProps {
  readonly conversationId: string;
  readonly editorRef: RefObject<ComposerEditorHandle | null>;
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
  return (
    <section aria-label={t('queueRegion')} className="baton-conversation grid min-w-0 gap-2">
      {queueErrorMessage && (
        <Banner appearance="conversation" variant="destructive" title={queueErrorMessage} />
      )}
      {paused && (
        <ConversationQueueStatus
          kind="paused"
          title={t('queuePaused')}
          description={conversation.queue.reason?.msg}
          actionLabel={t('queueResume')}
          disabled={Boolean(prioritySubmissionId)}
          onAction={resume}
        />
      )}
      {submissionIds.length > 0 ? (
        <ConversationQueueList>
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
        </ConversationQueueList>
      ) : (
        <p className="px-2 py-1.5 text-caption text-muted-foreground">{t('queuePausedEmpty')}</p>
      )}
    </section>
  );
});
