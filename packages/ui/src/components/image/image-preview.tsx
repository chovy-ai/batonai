import { memo } from 'react';
import type { CopyStatus } from '../../hooks/use-copy-feedback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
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
  const t = useTranslator(uiMessages);

  return (
    <Dialog
      title={name}
      width="viewport"
      trigger={
        <button
          type="button"
          aria-label={t('zoomImage', { name })}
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
              aria-label={copyAnnouncement || t('copyImage')}
            >
              <CopyFeedbackIcon status={copyStatus} />
              {t('copyImage')}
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
