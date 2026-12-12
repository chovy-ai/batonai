import { memo, type SyntheticEvent, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Play } from '../../icons';
import { Image } from '../image/image';

export const ConversationSentVideo = memo(function ConversationSentVideo({
  previewUrl,
  posterUrl,
  duration,
  onError,
}: {
  readonly previewUrl?: string;
  readonly posterUrl?: string;
  readonly duration?: string;
  readonly onError: () => void;
}) {
  const [videoLength, setVideoLength] = useState<{ url: string; value: string }>();
  const loaded = usePersistCallback((event: SyntheticEvent<HTMLVideoElement>) => {
    const seconds = Math.floor(event.currentTarget.duration);
    if (previewUrl && Number.isFinite(seconds)) {
      setVideoLength({
        url: previewUrl,
        value: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
      });
    }
  });
  const time = duration ?? (videoLength?.url === previewUrl ? videoLength?.value : undefined);
  return (
    <>
      {previewUrl ? (
        <video
          src={previewUrl}
          poster={posterUrl}
          preload="metadata"
          muted
          playsInline
          onLoadedMetadata={loaded}
          onError={onError}
          className="size-full object-cover"
        />
      ) : posterUrl ? (
        <Image src={posterUrl} alt="" onError={onError} className="size-full object-cover" />
      ) : null}
      <span
        aria-hidden="true"
        className="absolute top-[17.5px] left-1/2 flex size-6.25 -translate-x-1/2 items-center justify-center rounded-full bg-(--baton-sent-video-play) text-(--baton-sent-video-play-foreground) ring-shadow-sent-video-play"
      >
        <Play weight="fill" size={12} className="size-3" />
      </span>
      {time && (
        <span className="absolute bottom-1.5 left-2 flex h-4.25 w-9.5 items-center justify-center rounded-sm bg-(--baton-sent-video-badge) font-mono text-micro font-semibold text-media-badge-foreground ring-shadow-sent-video-badge">
          {time}
        </span>
      )}
    </>
  );
});
