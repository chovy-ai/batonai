import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ComposerEditorHandle } from '@batonai/ui/components';
import { Banner, ConversationQueueList, ConversationQueueStatus } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type DragEvent, type RefObject, useRef, useState } from 'react';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { ConversationQueueItem } from './conversation-queue-item';

interface ConversationQueueProps {
  readonly sessionKey: string;
  readonly readOnly?: boolean;
  readonly editorRef: RefObject<ComposerEditorHandle | null>;
  readonly onTransfer?: (submissionId: string, revision: number) => void;
}

export const ConversationQueue = observer(function ConversationQueue({
  sessionKey,
  readOnly,
  editorRef,
  onTransfer,
}: ConversationQueueProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const conversation = service.session(sessionKey);
  const QueueItem = service.slots(sessionKey).queueItem ?? ConversationQueueItem;
  const composer = service.composer(sessionKey);
  const cancel = usePersistCallback(() => {
    if (service.cancelComposerQueueEdit(sessionKey)) {
      editorRef.current?.focus({ preventScroll: true });
    }
  });
  const resume = usePersistCallback(() => service.resumeQueue(sessionKey));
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
      service.moveQueued(sessionKey, source.id, target, source.revision);
    }
    clearDrag();
  });
  const focusEditor = usePersistCallback(() => editorRef.current?.focus({ preventScroll: true }));
  const visibleIds =
    conversation?.queue.submissionIds.filter(
      (id) => conversation.submissions.get(id)?.item.kind !== 'delegation',
    ) ?? [];
  const latest = conversation?.turnIds.at(-1);
  const waitingForCapacity = Boolean(
    conversation &&
      !conversation.queue.paused &&
      conversation.queue.submissionIds.length &&
      (!latest || conversation.turns.get(latest)?.turn.status !== 'running'),
  );
  if (
    !conversation?.capabilities.queue ||
    (!conversation.queue.paused && !visibleIds.length && !waitingForCapacity)
  ) {
    return null;
  }

  const { paused, prioritySubmissionId } = conversation.queue;
  const { queueErrorMessage } = conversation;
  return (
    <section aria-label={t('queueRegion')} className="baton-conversation grid min-w-0 gap-2">
      {queueErrorMessage && (
        <Banner appearance="conversation" variant="destructive" title={queueErrorMessage} />
      )}
      {waitingForCapacity && (
        <p className="px-2 py-1.5 text-caption text-muted-foreground">{t('waitingCapacity')}</p>
      )}
      {paused && (
        <ConversationQueueStatus
          kind="paused"
          title={t('queuePaused')}
          description={conversation.queue.reason?.msg}
          actionLabel={t('queueResume')}
          disabled={
            readOnly ||
            conversation.queueUpdating ||
            Boolean(prioritySubmissionId) ||
            Boolean(conversation.stoppingTurnId)
          }
          onAction={resume}
        />
      )}
      {visibleIds.length > 0 ? (
        <ConversationQueueList>
          {visibleIds.map((id) => (
            <QueueItem
              key={id}
              id={id}
              sessionKey={sessionKey}
              readOnly={readOnly}
              editing={composer.queueEdit?.submissionId === id}
              locked={
                Boolean(composer.queueEdit) ||
                conversation.queueUpdating ||
                Boolean(conversation.stoppingTurnId) ||
                conversation.sync.status !== 'live'
              }
              saving={composer.savingQueueEdit}
              onCancel={cancel}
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
      ) : paused ? (
        <p className="px-2 py-1.5 text-caption text-muted-foreground">{t('queuePausedEmpty')}</p>
      ) : null}
    </section>
  );
});
