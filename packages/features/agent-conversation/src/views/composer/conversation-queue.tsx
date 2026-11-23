import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Alert, Button, Collapsible } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type DragEvent, type RefObject, useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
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
  return (
    <section
      aria-label="消息队列"
      className="min-w-0 overflow-hidden rounded-lg border border-border"
    >
      {queueErrorMessage && <Alert variant="destructive" title={queueErrorMessage} announce />}
      <div className="grid min-w-0">
        <div className="flex min-w-0 items-start gap-2 px-2">
          <div className="min-w-0 flex-1">
            <Collapsible
              title={`${prioritySubmissionId ? '正在切换消息' : paused ? '队列已暂停' : '排队中的消息'}（${submissionIds.length}）`}
              appearance="plain"
              defaultOpen
            >
              <ul className="baton-scrollbar grid max-h-32 min-w-0 gap-1 overflow-auto pb-1">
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
            </Collapsible>
          </div>
          <div className="my-1 shrink-0">
            <Button
              size="xs"
              variant="outline"
              disabled={Boolean(prioritySubmissionId)}
              onClick={paused ? resume : pause}
            >
              {paused ? '恢复队列' : '暂停队列'}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
});
