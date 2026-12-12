import { usePersistCallback } from '@batonai/ui';
import type { ComposerAttachmentItem } from '@batonai/ui/components';
import { useMemo } from 'react';
import type { ISessionBaseService, ISessionModel } from '../session-base/session-base.interface';

export interface SessionComposerSubmitPayload {
  readonly text: string;
  readonly files: readonly { fileId: string; name: string; mimeType: string; size: number }[];
  readonly paths: readonly { path: string; kind: 'file' | 'directory' }[];
}

export function useSessionComposerActions(
  sessionBase: ISessionBaseService,
  sessionKey: string,
  model: ISessionModel | undefined,
  onSubmitOverride?: (payload: SessionComposerSubmitPayload) => void,
) {
  const handleChange = usePersistCallback((text: string) =>
    sessionBase.setDraftText(sessionKey, text),
  );
  const handleSubmit = usePersistCallback(() => {
    const current = sessionBase.session(sessionKey);
    if (onSubmitOverride && current) {
      onSubmitOverride({
        text: current.draftText,
        files: [...current.attachments],
        paths: [...current.paths],
      });
      return;
    }
    void sessionBase.send(sessionKey);
  });
  const handlePasteLargeText = usePersistCallback(
    (text: string) => void sessionBase.addPastedText(sessionKey, text),
  );
  const handleSelectFiles = usePersistCallback((files: readonly File[]) => {
    for (const file of files) {
      void sessionBase.addFile(sessionKey, file);
    }
  });
  const handleInterrupt = usePersistCallback(() => void sessionBase.interrupt(sessionKey));
  const handleCancelEdit = usePersistCallback(() => sessionBase.cancelEditSubmission(sessionKey));
  const handleClearQuote = usePersistCallback(() => sessionBase.setQuote(sessionKey, undefined));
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
    const files: ComposerAttachmentItem[] = model.attachments.map((file) => ({
      id: file.fileId,
      name: file.name,
      kind: model.pastedFileIds.includes(file.fileId)
        ? 'pasted'
        : file.mimeType.startsWith('image/')
          ? 'image'
          : 'file',
      previewUrl: file.mimeType.startsWith('image/') ? sessionBase.fileUrl(file.fileId) : undefined,
    }));
    const paths: ComposerAttachmentItem[] = model.paths.map((item) => ({
      id: item.path,
      name: item.path,
      kind: item.kind === 'directory' ? 'directory' : 'path',
    }));
    return [...files, ...paths];
  }, [model, model?.attachments, model?.paths, model?.pastedFileIds, sessionBase]);

  return {
    handleChange,
    handleSubmit,
    handlePasteLargeText,
    handleSelectFiles,
    handleInterrupt,
    handleCancelEdit,
    handleClearQuote,
    handleRemoveAttachment,
    attachmentItems,
  };
}
