import { memo } from 'react';
import type { CopyStatus } from '../../hooks/use-copy-feedback';
import { Button } from '../button/button';
import { CopyFeedbackIcon } from '../copy-button/copy-feedback-icon';
import { Dialog } from '../dialog/dialog';
import { Image } from './image';

export const ImagePreview = memo(function ImagePreview({
  src,
  name,
  onCopy,
  copyStatus = 'idle',
  copyAnnouncement,
}: {
  readonly src: string;
  readonly name: string;
  readonly onCopy?: () => void;
  readonly copyStatus?: CopyStatus;
  readonly copyAnnouncement?: string;
}) {
  return (
    <Dialog
      title={name}
      width="viewport"
      trigger={
        <button
          type="button"
          aria-label={`放大图片 ${name}`}
          className="block max-w-full cursor-zoom-in rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Image
            src={src}
            alt={name}
            draggable={false}
            className="max-h-144 max-w-full object-contain"
          />
        </button>
      }
      footer={
        onCopy && (
          <>
            <Button
              size="xs"
              variant="outline"
              onClick={onCopy}
              aria-label={copyAnnouncement || '复制图片'}
            >
              <CopyFeedbackIcon status={copyStatus} />
              复制图片
            </Button>
            <span role="status" className="sr-only">
              {copyAnnouncement}
            </span>
          </>
        )
      }
    >
      <Image
        src={src}
        alt={name}
        draggable={false}
        className="mx-auto max-h-[calc(100dvh-10rem)] max-w-full object-contain"
      />
    </Dialog>
  );
});
