import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Link } from '../link/link';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import type { PullRequestActorView } from './pull-request-presentation';

export interface PullRequestActorLabelProps {
  readonly actor?: PullRequestActorView | null;
  readonly variant?: 'label' | 'avatar';
  readonly tooltip?: boolean;
  readonly profileUrl?: string;
  readonly openProfileLabel?: string;
  readonly onOpenProfile?: (url: string) => void;
  readonly className?: string;
}

export const PullRequestActorLabel = memo(function PullRequestActorLabel({
  actor,
  variant = 'label',
  tooltip = true,
  profileUrl,
  openProfileLabel = 'Open profile',
  onOpenProfile,
  className,
}: PullRequestActorLabelProps) {
  const login = actor?.login || 'ghost';
  const resolvedUrl = profileUrl || actor?.htmlUrl || '';

  const handleOpen = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    if (!resolvedUrl) {
      return;
    }
    if (onOpenProfile) {
      event.preventDefault();
      onOpenProfile(resolvedUrl);
    }
  });

  const labelContent = (
    <span className={cn('flex min-w-0 items-baseline', variant === 'label' && 'gap-1.5')}>
      <PullRequestActorAvatar actor={actor ?? undefined} className="self-center" />
      <span className={variant === 'label' ? 'truncate font-medium text-foreground' : 'sr-only'}>
        {login}
      </span>
    </span>
  );

  const placement = cn('flex min-w-0 shrink', className);
  if (!tooltip) {
    return <span className={placement}>{labelContent}</span>;
  }

  const tooltipLabel = resolvedUrl ? `${login} · ${openProfileLabel}` : login;

  return (
    <SharedTooltipTrigger label={tooltipLabel}>
      {resolvedUrl ? (
        <Link
          href={resolvedUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={variant === 'avatar' ? `${openProfileLabel}: ${login}` : undefined}
          onClick={handleOpen}
          className={cn(
            placement,
            'cursor-pointer rounded-sm text-inherit no-underline outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring',
          )}
        >
          {labelContent}
        </Link>
      ) : (
        <span className={placement}>{labelContent}</span>
      )}
    </SharedTooltipTrigger>
  );
});
