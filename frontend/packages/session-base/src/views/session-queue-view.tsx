import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ComposerQueuePanel,
  type ImageLightboxItem,
  type QueuedSubmissionView,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { ISessionBaseService } from '../session-base/contract/session-base.interface';
import {
  type IComposerModel,
  ISessionComposerService,
} from '../session-composer/contract/session-composer.interface';
import { sessionBaseMessages } from './session-base-i18n';

export interface SessionQueueViewProps {
  readonly sessionKey: string;
  readonly embedded?: boolean;
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
  readonly onPreviewGallery?: (images: readonly ImageLightboxItem[], index: number) => void;
}

export const SessionQueueView = observer(function SessionQueueView({
  sessionKey,
  embedded = false,
  onPreviewImage,
  onPreviewGallery,
}: SessionQueueViewProps) {
  const sessionBase = useService(ISessionBaseService);
  const composers = useService(ISessionComposerService);
  /** Image attachments whose download URLs are signed; the rest show once signed. */
  const imageThumbnails = (attachments: IComposerModel['attachments']) =>
    attachments.flatMap((attachment) => {
      const previewUrl = attachment.mimeType.startsWith('image/')
        ? sessionBase.attachmentUrl(attachment.resourceId)
        : undefined;
      return previewUrl ? [{ id: attachment.resourceId, name: attachment.name, previewUrl }] : [];
    });
  const t = useTranslator(sessionBaseMessages);
  const model = sessionBase.session(sessionKey);
  const [busySubmissionId, setBusySubmissionId] = useState<string | undefined>(undefined);

  const count = model?.queuedSubmissions.length ?? 0;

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
      steerNow: t('queueSteerNow'),
      remove: t('queueRemove'),
      cancelEdit: t('cancelEdit'),
      showAll: t('queueShowAll', { count }),
      showLess: t('queueShowLess'),
    }),
    [count, t],
  );

  const runQueueMutation = usePersistCallback(
    async (submissionId: string, work: () => Promise<void>) => {
      if (busySubmissionId !== undefined) {
        return;
      }
      setBusySubmissionId(submissionId);
      try {
        await work();
      } finally {
        setBusySubmissionId(undefined);
      }
    },
  );

  const handleTogglePaused = usePersistCallback((paused: boolean) => {
    void sessionBase.updateQueue(sessionKey, { type: paused ? 'pause' : 'resume' });
  });

  const handleEdit = usePersistCallback((submissionId: string) => {
    const submission = model?.submissions.find((item) => item.submissionId === submissionId);
    if (submission) {
      composers.startEdit(sessionKey, submissionId, submission.input);
    }
  });

  const handleCancelEdit = usePersistCallback(() => {
    composers.cancelEdit(sessionKey);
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
      void runQueueMutation(submissionId, () =>
        sessionBase.updateQueue(sessionKey, { type: 'reorder', submissionIds: ids }),
      );
    }
  });

  const handleSendNow = usePersistCallback((submissionId: string) => {
    const activeTurnId = sessionBase.session(sessionKey)?.activeTurnId;
    void runQueueMutation(submissionId, () =>
      sessionBase.updateQueue(sessionKey, {
        type: 'send_now',
        submissionId,
        expectedTurnId: activeTurnId,
      }),
    );
  });

  const handleRemove = usePersistCallback((submissionId: string) => {
    void runQueueMutation(submissionId, () =>
      sessionBase.updateQueue(sessionKey, { type: 'remove', submissionId }),
    );
  });

  const handlePreviewThumb = usePersistCallback((src: string, name: string) => {
    if (onPreviewGallery && model) {
      for (const submission of model.queuedSubmissions) {
        const thumbs = imageThumbnails(submission.input.attachments).map((thumb) => ({
          src: thumb.previewUrl,
          alt: thumb.name,
          name: thumb.name,
        }));
        const idx = thumbs.findIndex((item) => item.src === src);
        if (idx >= 0) {
          onPreviewGallery(thumbs, idx);
          return;
        }
      }
    }
    onPreviewImage?.(src, name, 0);
  });

  if (!model || model.queuedSubmissions.length === 0) {
    return null;
  }

  const items: readonly QueuedSubmissionView[] = model.queuedSubmissions.map((item) => ({
    submissionId: item.submissionId,
    text: item.input.text,
    attachmentCount: item.input.attachments.length,
    thumbnails: imageThumbnails(item.input.attachments),
  }));

  return (
    <ComposerQueuePanel
      items={items}
      paused={model.queue.paused}
      pauseReason={model.queue.reason?.msg}
      isRunning={model.isRunning}
      editingSubmissionId={composers.composer(sessionKey)?.editingSubmissionId}
      busySubmissionId={busySubmissionId}
      embedded={embedded}
      labels={labels}
      onTogglePaused={handleTogglePaused}
      onEdit={handleEdit}
      onCancelEdit={handleCancelEdit}
      onMove={handleMove}
      onSendNow={handleSendNow}
      onRemove={handleRemove}
      onPreviewImage={onPreviewGallery || onPreviewImage ? handlePreviewThumb : undefined}
    />
  );
});
