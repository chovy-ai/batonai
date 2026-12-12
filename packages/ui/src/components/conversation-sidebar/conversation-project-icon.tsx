import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Folder } from '../../icons';
import { cn } from '../../lib/cn';
import { Image } from '../image/image';

export interface ConversationProjectIconProps {
  readonly iconDataUrl?: string;
  readonly className?: string;
}

export const ConversationProjectIcon = memo(function ConversationProjectIcon({
  iconDataUrl,
  className,
}: ConversationProjectIconProps) {
  const [failedUrl, setFailedUrl] = useState<string | undefined>(undefined);

  const handleError = usePersistCallback(() => {
    setFailedUrl(iconDataUrl);
  });

  if (iconDataUrl && failedUrl !== iconDataUrl) {
    return (
      <Image
        src={iconDataUrl}
        alt=""
        aria-hidden
        onError={handleError}
        className={cn('size-4 shrink-0 rounded-xs object-cover', className)}
      />
    );
  }

  return (
    <Folder
      aria-hidden
      className={cn('size-4 shrink-0 text-(--baton-sidebar-icon-color)', className)}
    />
  );
});
