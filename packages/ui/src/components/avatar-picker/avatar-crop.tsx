import { type ChangeEvent, memo, useLayoutEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Button } from '../button/button';

interface AvatarCropProps {
  bitmap: ImageBitmap;
  onBack: () => void;
  onCrop: (file: File) => void;
}

const outputSize = 256;

export const AvatarCrop = memo(function AvatarCrop({ bitmap, onBack, onCrop }: AvatarCropProps) {
  const t = useTranslator(uiMessages);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(1);
  const [horizontal, setHorizontal] = useState(50);
  const [vertical, setVertical] = useState(50);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const alive = useRef(false);
  const side = Math.min(bitmap.width, bitmap.height) / zoom;

  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) {
      return;
    }
    context.clearRect(0, 0, outputSize, outputSize);
    context.drawImage(
      bitmap,
      ((bitmap.width - side) * horizontal) / 100,
      ((bitmap.height - side) * vertical) / 100,
      side,
      side,
      0,
      0,
      outputSize,
      outputSize,
    );
  }, [bitmap, side, horizontal, vertical]);

  const save = usePersistCallback(() => {
    const surface = canvas.current;
    if (!surface) {
      return;
    }
    setFailed(false);
    setBusy(true);
    surface.toBlob((blob) => {
      if (!alive.current) {
        return;
      }
      setBusy(false);
      if (!blob) {
        setFailed(true);
        return;
      }
      onCrop(new File([blob], 'avatar.png', { type: 'image/png' }));
    }, 'image/png');
  });
  const changeZoom = (event: ChangeEvent<HTMLInputElement>) =>
    setZoom(event.currentTarget.valueAsNumber);
  const changeHorizontal = (event: ChangeEvent<HTMLInputElement>) =>
    setHorizontal(event.currentTarget.valueAsNumber);
  const changeVertical = (event: ChangeEvent<HTMLInputElement>) =>
    setVertical(event.currentTarget.valueAsNumber);

  return (
    <div className="space-y-3">
      <canvas
        ref={canvas}
        width={outputSize}
        height={outputSize}
        role="img"
        aria-label={t('avatarCropPreview')}
        className="mx-auto size-48 rounded-full border border-border bg-muted"
      />
      <label className="flex items-center gap-3 text-label">
        <span className="w-18 shrink-0">{t('avatarZoom')}</span>
        <input
          type="range"
          min="1"
          max="3"
          step="0.05"
          value={zoom}
          onChange={changeZoom}
          className="min-w-0 flex-1 accent-link"
        />
      </label>
      <label className="flex items-center gap-3 text-label">
        <span className="w-18 shrink-0">{t('avatarHorizontalPosition')}</span>
        <input
          type="range"
          min="0"
          max="100"
          value={horizontal}
          onChange={changeHorizontal}
          disabled={bitmap.width === side}
          className="min-w-0 flex-1 accent-link"
        />
      </label>
      <label className="flex items-center gap-3 text-label">
        <span className="w-18 shrink-0">{t('avatarVerticalPosition')}</span>
        <input
          type="range"
          min="0"
          max="100"
          value={vertical}
          onChange={changeVertical}
          disabled={bitmap.height === side}
          className="min-w-0 flex-1 accent-link"
        />
      </label>
      {failed && (
        <p role="alert" className="text-label text-destructive">
          {t('avatarCropFailed')}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onBack} disabled={busy}>
          {t('avatarCropBack')}
        </Button>
        <Button onClick={save} disabled={busy} aria-busy={busy}>
          {t('avatarCropApply')}
        </Button>
      </div>
    </div>
  );
});
