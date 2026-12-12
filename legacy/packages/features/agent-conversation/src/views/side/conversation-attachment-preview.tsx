import { useService } from '@batonai/bedrock/di/react';
import { useCopyFeedback, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Alert,
  Button,
  CopyFeedbackIcon,
  Empty,
  ImagePreview,
  Link,
  Spinner,
  TruncatedText,
  toast,
  VideoPreview,
} from '@batonai/ui/components';
import { Download, RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { SideHtmlPreview } from './side-html-preview';
import { SidePdfPreview } from './side-pdf-preview';
import { SideTextPreview } from './side-text-preview';

interface Props {
  readonly fileId: string;
  readonly name: string;
}

interface DisplayFile {
  readonly blob: Blob;
  readonly url: string;
  readonly text?: string;
}

export const ConversationAttachmentPreview = observer(function ConversationAttachmentPreview({
  fileId,
  name,
}: Props) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const resource = service.attachment(fileId);
  const blob = resource?.status === 'ready' ? resource.value : undefined;
  const [display, setDisplay] = useState<DisplayFile>();
  const file = display?.blob === blob ? display : undefined;
  const image = blob?.type.startsWith('image/') === true;
  const pdf = blob?.type === 'application/pdf';
  const video = blob?.type.startsWith('video/') === true;
  useEffect(() => {
    if (!blob) {
      return;
    }
    const url = URL.createObjectURL(blob);
    let active = true;
    setDisplay({ blob, url });
    if (isTextFile(blob, name)) {
      void blob
        .slice(0, 1024 * 1024)
        .text()
        .then(
          (text) => {
            if (active) {
              setDisplay({ blob, url, text });
            }
          },
          () => {
            if (active) {
              toast.error(conversationMessages.t('attachmentReadFailed'));
            }
          },
        );
    }
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [blob, name]);
  const retry = usePersistCallback(() => service.loadAttachment(fileId, true));
  const feedback = useCopyFeedback(fileId, {
    copiedLabel: t('imageCopied'),
    errorLabel: t('imageCopyFailed'),
    write: async () => {
      if (blob && image) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png(blob) })]);
      }
    },
  });
  return (
    <section className="grid min-w-0 gap-3" aria-label={t('attachmentPreviewRegion')}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 text-label font-medium">
          <TruncatedText text={name} />
        </div>
        {file && (
          <Button variant="ghost" size="icon-xs" asChild>
            <Link
              href={file.url}
              download={name}
              variant="unstyled"
              aria-label={t('downloadAttachment')}
            >
              <Download aria-hidden="true" />
            </Link>
          </Button>
        )}
        {file && image && (
          <>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={feedback.announcement || t('copyImage')}
              onClick={feedback.copy}
            >
              <CopyFeedbackIcon status={feedback.status} />
            </Button>
            <span role="status" className="sr-only">
              {feedback.announcement}
            </span>
          </>
        )}
        <Button variant="ghost" size="icon-xs" aria-label={t('reloadAttachment')} onClick={retry}>
          <RefreshCw aria-hidden="true" />
        </Button>
      </div>
      {(!resource || resource.status === 'loading') && (
        <Spinner size="sm" aria-label={t('loadingAttachment')} />
      )}
      {resource?.status === 'error' && (
        <Alert variant="destructive" title={t('openAttachmentFailed')}>
          {resource.error.message}
        </Alert>
      )}
      {file && image && (
        <ImagePreview
          src={file.url}
          name={name}
          onCopy={feedback.copy}
          copyStatus={feedback.status}
          copyAnnouncement={feedback.announcement}
        />
      )}
      {file?.text !== undefined &&
        (file.blob.type === 'text/html' || /\.html?$/i.test(name) ? (
          <SideHtmlPreview source={file.text} active />
        ) : (
          <SideTextPreview text={file.text} name={name} />
        ))}
      {file?.text !== undefined && file.blob.size > 1024 * 1024 && (
        <p className="text-caption text-muted-foreground">{t('attachmentPreviewTruncated')}</p>
      )}
      {file && pdf && <SidePdfPreview blob={file.blob} name={name} active />}
      {file && video && <VideoPreview src={file.url} name={name} />}
      {file && !image && !pdf && !video && !isTextFile(file.blob, name) && (
        <Empty title={t('attachmentDownloadable')} density="compact" />
      )}
    </section>
  );
});

function isTextFile(file: Blob, name: string): boolean {
  return (
    file.type.startsWith('text/') || /\.(?:md|txt|csv|json|yaml|yml|log|xml|html?)$/i.test(name)
  );
}

async function png(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/png') {
    return blob;
  }
  const image = await createImageBitmap(blob);
  try {
    if (image.width * image.height > 24_000_000) {
      throw new Error(conversationMessages.t('imageTooLarge'));
    }
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error(conversationMessages.t('imageConvertFailed'));
    }
    context.drawImage(image, 0, 0);
    return await canvas.convertToBlob({ type: 'image/png' });
  } finally {
    image.close();
  }
}
