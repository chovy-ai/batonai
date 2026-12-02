import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationSentAttachment } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { ISessionBaseService, sentAttachmentKind } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { ConversationAttachmentDialog } from './conversation-attachment-dialog';

/** Sent media owns a preview hold for exactly the lifetime of its visible node. */
export const ConversationSentMedia = observer(function ConversationSentMedia({
  sessionKey,
  messageId,
  fileId,
}: {
  readonly sessionKey: string;
  readonly messageId: string;
  readonly fileId: string;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const [trigger, setTrigger] = useState<HTMLElement>();
  const changePreview = usePersistCallback((open: boolean) => {
    if (!open) {
      setTrigger(undefined);
    }
  });
  const file = service
    .session(sessionKey)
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
  const retry = usePersistCallback(() => {
    if (kind === 'image') {
      service.retryImage(fileId);
    } else {
      service.loadAttachment(fileId, true);
    }
  });
  const open = usePersistCallback((element: HTMLButtonElement) => {
    if (state?.status === 'error') {
      retry();
    } else if (file && !service.openAttachment(sessionKey, fileId, file.name)) {
      setTrigger(element);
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
        onRetryPreview={kind === 'image' ? retry : undefined}
      />
      {trigger && (
        <ConversationAttachmentDialog
          fileId={fileId}
          name={file.name}
          mediaType={file.mimeType}
          trigger={trigger}
          onOpenChange={changePreview}
        />
      )}
    </span>
  );
});
