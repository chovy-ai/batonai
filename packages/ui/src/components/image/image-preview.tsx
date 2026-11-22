import { memo } from 'react';
import { Button } from '../button/button';
import { Dialog } from '../dialog/dialog';
import { Image } from './image';

export const ImagePreview = memo(function ImagePreview({
  src,
  name,
  onCopy,
}: {
  readonly src: string;
  readonly name: string;
  readonly onCopy?: () => void;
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
          <Button size="xs" variant="outline" onClick={onCopy}>
            复制图片
          </Button>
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
