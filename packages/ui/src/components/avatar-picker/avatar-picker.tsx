import {
  type ChangeEvent,
  memo,
  type ReactElement,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Bot } from '../../icons';
import { Dialog } from '../dialog/dialog';
import { Image } from '../image/image';
import { AvatarChangeButton } from './avatar-change-button';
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
  const input = useRef<HTMLInputElement>(null);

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
  const selectEmoji = usePersistCallback((next: string) => {
    onChange({ kind: 'emoji', emoji: next });
    changeOpen(false);
  });
  const chooseImage = usePersistCallback(() => input.current?.click());
  const applyCrop = usePersistCallback((file: File) => {
    onChange({ kind: 'image', file });
    changeOpen(false);
  });
  const load = usePersistCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) {
      return;
    }
    if (!imageTypes.includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError('请选择不超过 10 MB 的图片。');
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
      title="头像"
      width="avatar"
      backdrop="blur"
      initialFocus="dialog"
      open={open}
      onOpenChange={changeOpen}
      trigger={trigger}
      onOpenAutoFocus={rememberFocus}
      onCloseAutoFocus={restoreFocus}
      footer={
        !bitmap && (
          <AvatarChangeButton
            emoji={emoji}
            emojis={emojis}
            loading={loading}
            onChooseImage={chooseImage}
            onChooseEmoji={selectEmoji}
          />
        )
      }
    >
      <div data-slot="avatar-picker">
        {bitmap ? (
          <AvatarCrop bitmap={bitmap} onBack={reset} onCrop={applyCrop} />
        ) : (
          <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
            {src ? (
              <Image alt={name} src={src} className="size-full object-contain" />
            ) : emoji ? (
              <span
                role="img"
                aria-label={name}
                className="text-(length:--baton-avatar-preview-emoji-size) leading-none"
              >
                {emoji}
              </span>
            ) : (
              <Bot className="size-24" aria-hidden="true" />
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="mt-2 text-label text-destructive">
            {error}
          </p>
        )}
        <input ref={input} type="file" accept={imageTypes.join(',')} hidden onChange={load} />
      </div>
    </Dialog>
  );
});
