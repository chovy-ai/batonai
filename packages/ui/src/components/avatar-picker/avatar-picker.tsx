import { type MouseEvent, memo, type ReactElement, useLayoutEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Avatar } from '../avatar/avatar';
import { Button } from '../button/button';
import { Dialog } from '../dialog/dialog';
import { Dropzone } from '../dropzone/dropzone';
import { AvatarCrop } from './avatar-crop';

export type AvatarPickerSelection =
  | { kind: 'image'; file: File }
  | { kind: 'emoji'; emoji: string };

export interface AvatarPickerProps {
  name: string;
  src?: string;
  emoji?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (value: AvatarPickerSelection) => void;
  trigger?: ReactElement;
  emojis?: readonly string[];
}

const defaultEmojis = [
  '🤖',
  '🦊',
  '🐱',
  '🐶',
  '🐼',
  '🐙',
  '🦉',
  '🦋',
  '🌱',
  '🌈',
  '✨',
  '⚡',
  '🔍',
  '📚',
  '🎨',
  '🛠️',
  '💡',
  '🚀',
];
const imageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];

export const AvatarPicker = memo(function AvatarPicker({
  name,
  src,
  emoji,
  open,
  onOpenChange,
  onChange,
  trigger,
  emojis = defaultEmojis,
}: AvatarPickerProps) {
  const [bitmap, setBitmap] = useState<ImageBitmap>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const request = useRef(0);
  const opener = useRef<HTMLElement | null>(null);

  useLayoutEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  useLayoutEffect(() => () => bitmap?.close(), [bitmap]);

  const reset = usePersistCallback(() => {
    request.current++;
    setBitmap(undefined);
    setError(undefined);
    setLoading(false);
  });
  useLayoutEffect(() => {
    if (!open) {
      reset();
    }
  }, [open]);

  const changeOpen = usePersistCallback((next: boolean) => {
    if (!next) {
      reset();
    }
    onOpenChange(next);
  });
  const selectEmoji = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.emoji;
    if (!next) {
      return;
    }
    onChange({ kind: 'emoji', emoji: next });
    changeOpen(false);
  });
  const applyCrop = usePersistCallback((file: File) => {
    onChange({ kind: 'image', file });
    changeOpen(false);
  });
  const rejectImage = usePersistCallback(() => {
    setError('请选择不超过 10 MB 的图片。');
  });
  const load = usePersistCallback(async ([file]: File[]) => {
    if (!file) {
      return;
    }
    const ticket = ++request.current;
    setError(undefined);
    setLoading(true);
    try {
      const image = await createImageBitmap(file);
      if (ticket === request.current) {
        setBitmap(image);
      } else {
        image.close();
      }
    } catch {
      if (ticket === request.current) {
        setError('无法打开图片。请选择另一张图片。');
      }
    } finally {
      if (ticket === request.current) {
        setLoading(false);
      }
    }
  });
  const rememberFocus = usePersistCallback(() => {
    if (!trigger && document.activeElement instanceof HTMLElement) {
      opener.current = document.activeElement;
    }
  });
  const restoreFocus = usePersistCallback((event: Event) => {
    if (!trigger && opener.current?.isConnected) {
      event.preventDefault();
      opener.current.focus({ preventScroll: true });
    }
  });

  return (
    <Dialog
      title="编辑头像"
      open={open}
      onOpenChange={changeOpen}
      trigger={trigger}
      onOpenAutoFocus={rememberFocus}
      onCloseAutoFocus={restoreFocus}
    >
      <div data-slot="avatar-picker" className="space-y-4 pb-2">
        {bitmap ? (
          <AvatarCrop bitmap={bitmap} onBack={reset} onCrop={applyCrop} />
        ) : (
          <>
            <div className="flex justify-center py-3">
              <Avatar name={name} src={src} fallback={emoji} size="preview" />
            </div>
            <Dropzone
              title={loading ? '正在打开图片…' : '上传图片'}
              description="选择图片后可以裁剪。"
              accept={imageTypes}
              maxSizeBytes={10 * 1024 * 1024}
              multiple={false}
              disabled={loading}
              error={error}
              size="compact"
              onFilesAccepted={load}
              onFilesRejected={rejectImage}
            />
            <div>
              <p className="mb-2 text-label font-medium">Emoji</p>
              <div className="grid grid-cols-6 gap-1">
                {emojis.map((option) => (
                  <Button
                    key={option}
                    data-emoji={option}
                    aria-pressed={emoji === option}
                    variant={emoji === option ? 'selected' : 'ghost'}
                    size="icon"
                    onClick={selectEmoji}
                  >
                    <span className="text-title">{option}</span>
                  </Button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
});
