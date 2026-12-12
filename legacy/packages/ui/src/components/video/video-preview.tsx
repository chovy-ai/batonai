import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Alert } from '../alert/alert';

/** Uses native playback controls; opening a preview never starts playback automatically. */
export const VideoPreview = memo(function VideoPreview({
  src,
  name,
}: {
  readonly src: string;
  readonly name: string;
}) {
  const t = useTranslator(uiMessages);
  const [failedSource, setFailedSource] = useState<string>();
  const fail = usePersistCallback(() => setFailedSource(src));
  return failedSource === src ? (
    <Alert announce variant="destructive" title={t('videoPlaybackFailed')} />
  ) : (
    <video
      key={src}
      data-slot="video-preview"
      src={src}
      aria-label={name}
      controls
      muted
      playsInline
      preload="metadata"
      onError={fail}
      className="max-h-144 w-full min-w-0 rounded-lg bg-code object-contain ring-shadow-control"
    />
  );
});
