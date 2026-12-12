import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ComposerQueuePanel, type QueuedSubmissionView } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { ISessionBaseService } from '../session-base/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';

export interface SessionQueueViewProps {
  readonly sessionKey: string;
}

export const SessionQueueView = observer(function SessionQueueView({
  sessionKey,
}: SessionQueueViewProps) {
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);
  const model = sessionBase.session(sessionKey);

  const labels = useMemo(
    () => ({
      title: t('queueTitle'),
      paused: t('queuePaused'),
      pause: t('queuePause'),
      resume: t('queueResume'),
      edit: t('queueEdit'),
      moveUp: t('queueMoveUp'),
      moveDown: t('queueMoveDown'),
      sendNow: t('queueSendNow'),
      remove: t('queueRemove'),
    }),
    [t],
  );

  const handleTogglePaused = usePersistCallback((paused: boolean) => {
    void sessionBase.updateQueue(sessionKey, { type: paused ? 'pause' : 'resume' });
  });

  const handleEdit = usePersistCallback((submissionId: string) => {
    sessionBase.startEditSubmission(sessionKey, submissionId);
  });

  const handleMove = usePersistCallback((submissionId: string, direction: -1 | 1) => {
    const current = sessionBase.session(sessionKey);
    if (!current) {
      return;
    }
    const ids = [...current.queue.submissionIds];
    const index = ids.indexOf(submissionId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) {
      return;
    }
    const [moved] = ids.splice(index, 1);
    if (moved) {
      ids.splice(target, 0, moved);
      void sessionBase.updateQueue(sessionKey, { type: 'reorder', submissionIds: ids });
    }
  });

  const handleSendNow = usePersistCallback((submissionId: string) => {
    const activeTurnId = sessionBase.session(sessionKey)?.activeTurnId;
    void sessionBase.updateQueue(sessionKey, {
      type: 'send_now',
      submissionId,
      expectedTurnId: activeTurnId,
    });
  });

  const handleRemove = usePersistCallback((submissionId: string) => {
    void sessionBase.updateQueue(sessionKey, { type: 'remove', submissionId });
  });

  if (!model || model.queuedSubmissions.length === 0) {
    return null;
  }

  const items: readonly QueuedSubmissionView[] = model.queuedSubmissions.map((item) => ({
    submissionId: item.submissionId,
    text: item.item.text,
    attachmentCount: item.item.files.length + item.item.paths.length,
  }));

  return (
    <ComposerQueuePanel
      items={items}
      paused={model.queue.paused}
      editingSubmissionId={model.editingSubmissionId}
      labels={labels}
      onTogglePaused={handleTogglePaused}
      onEdit={handleEdit}
      onMove={handleMove}
      onSendNow={handleSendNow}
      onRemove={handleRemove}
    />
  );
});
