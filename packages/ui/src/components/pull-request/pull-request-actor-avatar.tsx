import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Image } from '../image/image';
import type { PullRequestActorView } from './pull-request-presentation';

export interface PullRequestActorAvatarProps {
  readonly actor?: PullRequestActorView;
  readonly className?: string;
}

export const PullRequestActorAvatar = memo(function PullRequestActorAvatar({
  actor,
  className,
}: PullRequestActorAvatarProps) {
  const login = actor?.login || 'ghost';
  const avatarUrl = actor?.avatarUrl || '';
  const [failedUrl, setFailedUrl] = useState<string>('');

  const handleError = usePersistCallback(() => {
    setFailedUrl(avatarUrl);
  });

  if (!avatarUrl || failedUrl === avatarUrl) {
    const initial = [...login][0]?.toUpperCase() ?? '?';
    return (
      <span
        aria-hidden
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground',
          className,
        )}
      >
        <svg aria-hidden viewBox="0 0 16 16" className="size-full">
          <text
            x="8"
            y="8.5"
            textAnchor="middle"
            dominantBaseline="central"
            fill="currentColor"
            fontSize="9"
            fontWeight="500"
          >
            {initial}
          </text>
        </svg>
      </span>
    );
  }

  return (
    <Image
      aria-hidden
      alt=""
      src={avatarUrl}
      loading="lazy"
      onError={handleError}
      className={cn('size-4 shrink-0 rounded-full bg-muted object-cover', className)}
    />
  );
});
