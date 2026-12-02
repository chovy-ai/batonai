import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Alert,
  Button,
  Dialog,
  Empty,
  Image,
  Link,
  Spinner,
  VideoPreview,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';

export const ConversationAttachmentDialog = observer(function ConversationAttachmentDialog({
  fileId,
  name,
  mediaType,
  onOpenChange,
  trigger,
}: {
  readonly fileId: string;
  readonly name: string;
  readonly mediaType: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly trigger: HTMLElement | undefined;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const preview = service.attachmentPreview(fileId);
  const [failedUrl, setFailedUrl] = useState<string>();
  const value = preview?.status === 'ready' ? preview.value : undefined;
  const image = mediaType.startsWith('image/');
  const video = mediaType.startsWith('video/');
  const fail = usePersistCallback(() => setFailedUrl(value?.url));
  const retry = usePersistCallback(() => service.loadAttachment(fileId, true));
  const restoreFocus = usePersistCallback((event: Event) => {
    if (trigger?.isConnected) {
      event.preventDefault();
      trigger.focus({ preventScroll: true });
    }
  });
  const mount = useMemo(
    () => (node: HTMLDivElement | null) => {
      if (node) {
        const hold = service.holdAttachment(fileId);
        return () => hold.dispose();
      }
    },
    [fileId, service],
  );
  return (
    <Dialog
      title={name}
      width="viewport"
      open
      onOpenChange={onOpenChange}
      onCloseAutoFocus={restoreFocus}
      footer={
        value && (
          <Button variant="outline" size="sm" asChild>
            <Link href={value.url} download={name} variant="unstyled">
              {t('downloadAttachment')}
            </Link>
          </Button>
        )
      }
    >
      <div ref={mount} className="grid min-w-0 gap-2">
        {(!preview || preview.status === 'loading') && (
          <Spinner size="sm" aria-label={t('loadingAttachment')} />
        )}
        {(preview?.status === 'error' || (value && failedUrl === value.url)) && (
          <Alert
            variant="destructive"
            announce
            title={t('attachmentPreviewFailed')}
            action={
              <Button variant="outline" size="sm" onClick={retry}>
                {t('retryPreview')}
              </Button>
            }
          >
            {preview?.status === 'error' ? preview.error.message : undefined}
          </Alert>
        )}
        {value && value.url !== failedUrl && image && (
          <Image
            src={value.url}
            alt={name}
            onError={fail}
            className="mx-auto max-h-144 max-w-full object-contain"
          />
        )}
        {value && video && <VideoPreview src={value.url} name={name} />}
        {value?.text !== undefined && (
          <pre className="baton-scrollbar max-h-96 overflow-auto whitespace-pre-wrap wrap-anywhere font-mono text-caption">
            {value.text}
          </pre>
        )}
        {value && !image && !video && value.text === undefined && (
          <Empty title={t('attachmentDownloadable')} density="compact" />
        )}
      </div>
    </Dialog>
  );
});
