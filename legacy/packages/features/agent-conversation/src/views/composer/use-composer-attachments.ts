import { useTranslator } from '@batonai/ui';
import type { ConversationComposerProps } from '@batonai/ui/components';
import { useMemo } from 'react';
import type { IComposerModel } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

export function useComposerAttachments(
  attachmentList: IComposerModel['attachmentList'],
  pathEntries: IComposerModel['pathEntries'],
): ConversationComposerProps['attachments'] {
  const t = useTranslator(conversationMessages);
  return useMemo<ConversationComposerProps['attachments']>(
    () => [
      ...attachmentList.map((item) => ({
        id: item.key,
        foldedPaste: item.foldedPaste,
        name:
          item.status === 'uploading' ? t('uploadingAttachment', { name: item.name }) : item.name,
        mimeType: item.mimeType,
        sizeBytes: item.size,
        previewText: item.previewText,
        charCount: item.charCount,
        previewUrl: item.previewUrl,
        duration: item.duration,
        uploadFailed: item.status === 'error',
      })),
      ...pathEntries.map(([key, path]) => ({ id: key, name: path.path })),
    ],
    [attachmentList, pathEntries, t],
  );
}
