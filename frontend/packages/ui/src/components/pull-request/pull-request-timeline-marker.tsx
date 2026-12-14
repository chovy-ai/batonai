import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import type { PullRequestActorView } from './pull-request-presentation';

export interface PullRequestTimelineMarkerProps {
  readonly actor?: PullRequestActorView;
  readonly icon?: ReactNode;
  readonly muted?: boolean;
  readonly className?: string;
}

export const PullRequestTimelineMarker = memo(function PullRequestTimelineMarker({
  actor,
  icon,
  muted = false,
  className,
}: PullRequestTimelineMarkerProps) {
  return (
    <span
      className={cn(
        'absolute top-1/2 left-0 z-10 flex size-8 -translate-y-1/2 items-center justify-center bg-background',
        className,
      )}
    >
      {actor ? (
        <PullRequestActorAvatar
          actor={actor}
          className={cn(
            'size-7 bg-muted text-3xs transition-opacity',
            muted && 'opacity-45 grayscale',
          )}
        />
      ) : (
        <span className="flex size-7 items-center justify-center bg-background text-muted-foreground">
          {icon}
        </span>
      )}
    </span>
  );
});
