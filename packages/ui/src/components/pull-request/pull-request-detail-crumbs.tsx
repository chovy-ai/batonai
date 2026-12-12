import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowLeft, ExternalLink } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { PullRequestStatusKind } from './pull-request-presentation';

export interface PullRequestDetailCrumbsProps {
  readonly repository: string;
  readonly number: number;
  readonly title: string;
  readonly status: PullRequestStatusKind;
  readonly isDraft?: boolean;
  readonly condensed?: boolean;
  readonly repositoryUrl?: string;
  readonly pullRequestUrl?: string;
  readonly backLabel?: string;
  readonly openRepositoryLabel?: string;
  readonly openPullRequestLabel?: string;
  readonly onBack?: () => void;
  readonly onOpenUrl?: (url: string) => void;
  readonly onNumberContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void;
}

const ROW_CLASS_NAME =
  'col-start-1 row-start-1 flex min-w-0 items-center gap-1 text-sm text-muted-foreground transition-[opacity,transform] ease-out motion-reduce:transform-none motion-reduce:transition-none sm:text-xs';

function resolveNumberToneClassName(status: PullRequestStatusKind, isDraft: boolean): string {
  if (status === 'open' && isDraft) {
    return 'text-muted-foreground';
  }
  if (status === 'merged') {
    return 'text-pr-merged';
  }
  if (status === 'closed') {
    return 'text-destructive';
  }
  return 'text-success-foreground';
}

export const PullRequestDetailCrumbs = memo(function PullRequestDetailCrumbs({
  repository,
  number,
  title,
  status,
  isDraft = false,
  condensed = false,
  repositoryUrl,
  pullRequestUrl,
  backLabel = 'Back to pull requests',
  openRepositoryLabel,
  openPullRequestLabel = 'Open on GitHub',
  onBack,
  onOpenUrl,
  onNumberContextMenu,
}: PullRequestDetailCrumbsProps) {
  const toneClassName = resolveNumberToneClassName(status, isDraft);

  const handleOpenRepo = usePersistCallback(() => {
    if (repositoryUrl) {
      onOpenUrl?.(repositoryUrl);
    }
  });

  const handleOpenPr = usePersistCallback(() => {
    if (pullRequestUrl) {
      onOpenUrl?.(pullRequestUrl);
    }
  });

  const handleAuxOpenRepo = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.button === 1 && repositoryUrl) {
      onOpenUrl?.(repositoryUrl);
    }
  });

  const handleAuxOpenPr = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.button === 1 && pullRequestUrl) {
      onOpenUrl?.(pullRequestUrl);
    }
  });

  const handleBack = usePersistCallback(() => {
    onBack?.();
  });

  const repoTooltip = openRepositoryLabel ?? repository;
  const prAriaLabel = `${openPullRequestLabel} #${number}`;

  return (
    <div className="grid h-7 min-w-0 items-center overflow-hidden pl-4">
      <div
        aria-hidden={condensed}
        inert={condensed}
        className={cn(
          ROW_CLASS_NAME,
          condensed
            ? 'pointer-events-none -translate-y-1 opacity-0 duration-100'
            : 'translate-y-0 opacity-100 delay-50 duration-150',
        )}
      >
        {onBack ? (
          <SharedTooltipTrigger label={backLabel}>
            <Button
              size="icon-micro"
              variant="ghost-muted"
              tabIndex={condensed ? -1 : undefined}
              onClick={handleBack}
              className="-ml-1.5"
              aria-label={backLabel}
            >
              <ArrowLeft aria-hidden className="size-3.5" />
            </Button>
          </SharedTooltipTrigger>
        ) : null}
        <SharedTooltipTrigger label={repoTooltip}>
          {repositoryUrl ? (
            <button
              type="button"
              tabIndex={condensed ? -1 : undefined}
              onClick={handleOpenRepo}
              onAuxClick={handleAuxOpenRepo}
              className="min-w-0 cursor-pointer truncate text-left font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              {repository}
            </button>
          ) : (
            <span className="min-w-0 truncate font-medium text-muted-foreground">{repository}</span>
          )}
        </SharedTooltipTrigger>
        <SharedTooltipTrigger label={openPullRequestLabel}>
          <button
            type="button"
            tabIndex={condensed ? -1 : undefined}
            onClick={handleOpenPr}
            onAuxClick={handleAuxOpenPr}
            onContextMenu={onNumberContextMenu}
            aria-label={prAriaLabel}
            className={cn(
              'inline-flex shrink-0 cursor-pointer items-center gap-0.5 font-medium underline-offset-2 hover:underline',
              toneClassName,
            )}
          >
            <span>{`#${number}`}</span>
            <ExternalLink aria-hidden className="size-2.5" />
          </button>
        </SharedTooltipTrigger>
      </div>

      <div
        aria-hidden={!condensed}
        inert={!condensed}
        className={cn(
          ROW_CLASS_NAME,
          condensed
            ? 'translate-y-0 opacity-100 delay-50 duration-150'
            : 'pointer-events-none translate-y-1 opacity-0 duration-100',
        )}
      >
        {onBack ? (
          <SharedTooltipTrigger label={backLabel}>
            <Button
              size="icon-micro"
              variant="ghost-muted"
              tabIndex={condensed ? undefined : -1}
              onClick={handleBack}
              className="-ml-1.5"
              aria-label={backLabel}
            >
              <ArrowLeft aria-hidden className="size-3.5" />
            </Button>
          </SharedTooltipTrigger>
        ) : null}
        <SharedTooltipTrigger label={openPullRequestLabel}>
          <button
            type="button"
            tabIndex={condensed ? undefined : -1}
            onClick={handleOpenPr}
            onAuxClick={handleAuxOpenPr}
            onContextMenu={onNumberContextMenu}
            aria-label={prAriaLabel}
            className={cn(
              'inline-flex shrink-0 cursor-pointer items-center gap-0.5 font-medium underline-offset-2 hover:underline',
              toneClassName,
            )}
          >
            <span>{`#${number}`}</span>
            <ExternalLink aria-hidden className="size-2.5" />
          </button>
        </SharedTooltipTrigger>
        <SharedTooltipTrigger label={title}>
          <span className="min-w-0 truncate font-medium text-foreground">{title}</span>
        </SharedTooltipTrigger>
      </div>
    </div>
  );
});
