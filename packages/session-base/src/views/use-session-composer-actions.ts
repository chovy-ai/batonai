import { usePersistCallback } from '@batonai/ui';
import type { ComposerAttachmentItem, ImageLightboxItem } from '@batonai/ui/components';
import { useMemo } from 'react';
import type { ISessionBaseService, ISessionModel } from '../session-base/session-base.interface';

export interface SessionComposerSubmitPayload {
  readonly text: string;
  readonly files: readonly { fileId: string; name: string; mimeType: string; size: number }[];
  readonly paths: readonly { path: string; kind: 'file' | 'directory' }[];
}

export interface SessionComposerPreferences {
  readonly sendShortcut: 'modifier_enter' | 'enter' | 'single_line_enter';
  readonly runningAction: 'steer' | 'queue';
}

export function buildComposerLabels(t: (key: never) => string) {
  const tr = t as unknown as (key: string) => string;
  return {
    trigger: {
      compactCommandDesc: tr('compactCommandDesc'),
      clearCommandDesc: tr('clearCommandDesc'),
      commandBadge: tr('commandBadge'),
      skillBadge: tr('skillBadge'),
      folderBadge: tr('folderBadge'),
    },
    primary: {
      send: tr('send'),
      stop: tr('stop'),
      stopping: tr('stopping'),
      steer: tr('steer'),
      queue: tr('queue'),
      saveEdit: tr('saveEdit'),
      steerTooltip: tr('steerTooltip'),
      queueTooltip: tr('queueTooltip'),
    },
  };
}

export function buildComposerPrimaryActions(
  model: ISessionModel,
  runningAction: 'steer' | 'queue',
  labels: ReturnType<typeof buildComposerLabels>['primary'],
  handlers: {
    onSubmit: () => void;
    onAlternateSubmit: () => void;
    onInterrupt: () => void;
  },
) {
  return {
    isRunning: model.isRunning,
    runId: model.activeTurnId,
    canSend: model.canSend,
    isEditing: Boolean(model.editingSubmissionId),
    isSending: model.isSending,
    runningAction,
    labels,
    ...handlers,
  };
}

export function useSessionComposerActions(
  sessionBase: ISessionBaseService,
  sessionKey: string,
  model: ISessionModel | undefined,
  onSubmitOverride?: (payload: SessionComposerSubmitPayload) => void,
  runningAction: 'steer' | 'queue' = 'steer',
  onPreviewImage?: (src: string, alt?: string, index?: number) => void,
  onPreviewGallery?: (images: readonly ImageLightboxItem[], index: number) => void,
) {
  const handleChange = usePersistCallback((text: string) =>
    sessionBase.setDraftText(sessionKey, text),
  );

  const dispatchSubmit = usePersistCallback((alternate: boolean) => {
    const current = sessionBase.session(sessionKey);
    if (!current?.canSend) {
      return;
    }
    if (onSubmitOverride) {
      onSubmitOverride({
        text: current.draftText,
        files: [...current.attachments],
        paths: [...current.paths],
      });
      return;
    }
    if (current.isRunning && !current.editingSubmissionId) {
      const action = alternate ? (runningAction === 'steer' ? 'queue' : 'steer') : runningAction;
      if (action === 'steer') {
        void sessionBase.steer(sessionKey);
        return;
      }
    }
    void sessionBase.send(sessionKey);
  });

  const handleSubmit = usePersistCallback(() => dispatchSubmit(false));
  const handleAlternateSubmit = usePersistCallback(() => dispatchSubmit(true));
  const handlePasteLargeText = usePersistCallback(
    (text: string) => void sessionBase.addPastedText(sessionKey, text),
  );
  const handleSelectFiles = usePersistCallback((files: readonly File[]) => {
    for (const file of files) {
      void sessionBase.addFile(sessionKey, file);
    }
  });
  const handleRetryUpload = usePersistCallback((pendingId: string) => {
    void sessionBase.retryUpload(sessionKey, pendingId);
  });
  const handleInterrupt = usePersistCallback(() => void sessionBase.interrupt(sessionKey));
  const handleCancelEdit = usePersistCallback(() => sessionBase.cancelEditSubmission(sessionKey));
  const handleClearQuote = usePersistCallback(() => sessionBase.setQuote(sessionKey, undefined));
  const handleRecallLatest = usePersistCallback(() => {
    const current = sessionBase.session(sessionKey);
    const latest = current?.queuedSubmissions.at(-1);
    if (!latest) {
      return false;
    }
    sessionBase.startEditSubmission(sessionKey, latest.submissionId);
    return true;
  });
  const handleMentionPathsChange = usePersistCallback((activePaths: readonly string[]) => {
    sessionBase.syncMentionPaths(sessionKey, activePaths);
  });
  const handleRemoveAttachment = usePersistCallback(
    (id: string, kind: ComposerAttachmentItem['kind']) => {
      if (kind === 'path' || kind === 'directory') {
        sessionBase.removePath(sessionKey, id);
      } else {
        sessionBase.removeAttachment(sessionKey, id);
      }
    },
  );

  const attachmentItems = useMemo<readonly ComposerAttachmentItem[]>(() => {
    if (!model) {
      return [];
    }
    const uploaded: ComposerAttachmentItem[] = model.attachments.map((file) => ({
      id: file.fileId,
      name: file.name,
      kind: model.pastedFileIds.includes(file.fileId)
        ? 'pasted'
        : file.mimeType.startsWith('image/')
          ? 'image'
          : 'file',
      previewUrl: file.mimeType.startsWith('image/') ? sessionBase.fileUrl(file.fileId) : undefined,
      sizeBytes: file.size,
      pastedText: model.pastedTextByFileId[file.fileId],
    }));
    const pending: ComposerAttachmentItem[] = model.pendingUploads.map((item) => ({
      id: item.id,
      name: item.name,
      kind: item.mimeType.startsWith('image/') ? 'image' : 'file',
      previewUrl: item.previewUrl,
      sizeBytes: item.size,
      uploadProgress: item.error ? undefined : item.progress,
      uploadError: item.error,
    }));
    const paths: ComposerAttachmentItem[] = model.paths
      .filter((item) => !model.draftText.includes(`@${item.path}`))
      .map((item) => ({
        id: item.path,
        name: item.path,
        kind: item.kind === 'directory' ? 'directory' : 'path',
      }));
    const references: ComposerAttachmentItem[] = model.references.map((item) => ({
      id: item.id,
      name: item.label,
      kind: 'file',
    }));
    return [...uploaded, ...pending, ...paths, ...references];
  }, [
    model,
    model?.attachments,
    model?.draftText,
    model?.pastedFileIds,
    model?.pastedTextByFileId,
    model?.paths,
    model?.pendingUploads,
    model?.references,
    sessionBase,
  ]);

  const handlePreviewAttachmentImage = usePersistCallback(
    (src: string, alt?: string, index: number = 0) => {
      if (onPreviewGallery) {
        const gallery = attachmentItems
          .filter(
            (item): item is ComposerAttachmentItem & { previewUrl: string } =>
              item.kind === 'image' && Boolean(item.previewUrl),
          )
          .map((item) => ({ src: item.previewUrl, alt: item.name, name: item.name }));
        if (gallery.length > 0) {
          onPreviewGallery(gallery, Math.min(index, gallery.length - 1));
          return;
        }
      }
      onPreviewImage?.(src, alt, index);
    },
  );

  const mentionPaths = useMemo(
    () => (model ? model.paths.map((item) => ({ path: item.path, kind: item.kind })) : []),
    [model, model?.paths],
  );

  return {
    handleChange,
    handleSubmit,
    handleAlternateSubmit,
    handlePasteLargeText,
    handleSelectFiles,
    handleRetryUpload,
    handleInterrupt,
    handleCancelEdit,
    handleClearQuote,
    handleRecallLatest,
    handleMentionPathsChange,
    handleRemoveAttachment,
    handlePreviewAttachmentImage,
    attachmentItems,
    mentionPaths,
  };
}
