import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationSentAttachment } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import {
  IAgentConversationService,
  sentAttachmentKind,
} from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

/** Sent media owns a preview hold for exactly the lifetime of its visible node. */
export const ConversationSentMedia = observer(function ConversationSentMedia({
  conversationId,
  messageId,
  fileId,
}: {
  readonly conversationId: string;
  readonly messageId: string;
  readonly fileId: string;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const file = service
    .conversation(conversationId)
    ?.messages.get(messageId)
    ?.message.files.find((file) => file.fileId === fileId);
  const kind = file ? sentAttachmentKind(file) : 'file';
  const image = kind === 'image' ? service.image(fileId) : undefined;
  const preview =
    kind === 'video' || kind === 'pasted' ? service.attachmentPreview(fileId) : undefined;
  const state = image ?? preview;
  const mount = useMemo(
    () => (node: HTMLSpanElement | null) => {
      if (!node || kind === 'file') {
        return;
      }
      const hold = kind === 'image' ? service.holdImage(fileId) : service.holdAttachment(fileId);
      return () => hold.dispose();
    },
    [service, fileId, kind],
  );
  const open = usePersistCallback(() => {
    if (state?.status === 'error') {
      if (kind === 'image') {
        service.retryImage(fileId);
      } else {
        service.loadAttachment(fileId, true);
      }
    } else if (file) {
      service.openAttachment(conversationId, fileId, file.name);
    }
  });
  if (!file) {
    return null;
  }
  const previewText = preview?.status === 'ready' ? preview.value.text : undefined;
  return (
    <span ref={mount} className="inline-flex max-w-full">
      <ConversationSentAttachment
        name={file.name}
        kind={kind}
        previewUrl={
          image?.status === 'ready'
            ? image.url
            : preview?.status === 'ready'
              ? preview.value.url
              : undefined
        }
        previewText={previewText}
        charCount={file.size <= 1024 * 1024 ? previewText?.length : undefined}
        pendingLabel={
          kind !== 'file' && (!state || state.status === 'loading')
            ? t('loadingAttachment')
            : undefined
        }
        error={state?.status === 'error' ? state.error.message : undefined}
        onOpen={open}
      />
    </span>
  );
});
