import { useService } from '@batonai/bedrock/di/react';
import { useCopyFeedback, usePersistCallback } from '@batonai/ui';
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
} from '@batonai/ui/components';
import { Download, RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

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
  const service = useService(IAgentConversationService);
  const resource = service.attachment(fileId);
  const blob = resource?.status === 'ready' ? resource.value : undefined;
  const [display, setDisplay] = useState<DisplayFile>();
  const file = display?.blob === blob ? display : undefined;
  const image = blob?.type.startsWith('image/') === true;
  const pdf = blob?.type === 'application/pdf';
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
              toast.error('无法读取附件内容');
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
    copiedLabel: '已复制图片',
    errorLabel: '无法复制图片，请重试',
    write: async () => {
      if (blob && image) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png(blob) })]);
      }
    },
  });
  return (
    <section className="grid min-w-0 gap-3" aria-label="附件预览">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 text-label font-medium">
          <TruncatedText text={name} />
        </div>
        {file && (
          <Button variant="ghost" size="icon-xs" asChild>
            <Link href={file.url} download={name} variant="unstyled" aria-label="下载附件">
              <Download aria-hidden="true" />
            </Link>
          </Button>
        )}
        {file && image && (
          <>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={feedback.announcement || '复制图片'}
              onClick={feedback.copy}
            >
              <CopyFeedbackIcon status={feedback.status} />
            </Button>
            <span role="status" className="sr-only">
              {feedback.announcement}
            </span>
          </>
        )}
        <Button variant="ghost" size="icon-xs" aria-label="重新读取附件" onClick={retry}>
          <RefreshCw aria-hidden="true" />
        </Button>
      </div>
      {(!resource || resource.status === 'loading') && (
        <Spinner size="sm" aria-label="正在读取附件" />
      )}
      {resource?.status === 'error' && (
        <Alert variant="destructive" title="无法打开附件">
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
        <p className="text-caption text-muted-foreground">仅显示附件开头的内容</p>
      )}
      {file && pdf && <SidePdfPreview blob={file.blob} name={name} active />}
      {file && !image && !pdf && !isTextFile(file.blob, name) && (
        <Empty title="可下载此附件" density="compact" />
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
      throw new Error('图片过大');
    }
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('无法转换图片');
    }
    context.drawImage(image, 0, 0);
    return await canvas.convertToBlob({ type: 'image/png' });
  } finally {
    image.close();
  }
}
