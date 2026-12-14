import { memo } from 'react';
import { Check, Copy } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface UserMessageFooterProps {
  readonly timestamp?: string;
  readonly fullTimestamp?: string;
  readonly copied: boolean;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly showCopy?: boolean;
  readonly floating?: boolean;
  readonly className?: string;
  readonly onCopy: () => void;
}

export const UserMessageFooter = memo(function UserMessageFooter({
  timestamp,
  fullTimestamp,
  copied,
  copyLabel,
  copiedLabel,
  showCopy = true,
  floating = false,
  className,
  onCopy,
}: UserMessageFooterProps) {
  const activeCopyLabel = copied ? copiedLabel : copyLabel;

  return (
    <div
      className={cn(
        'flex items-center justify-end gap-x-2 gap-y-0.5 text-xs tabular-nums opacity-0 transition-opacity duration-200 pointer-coarse:opacity-100 focus-within:opacity-100 group-hover/user:opacity-100',
        floating ? 'flex-wrap' : 'shrink-0',
        className,
      )}
    >
      {timestamp ? (
        <SharedTooltipTrigger label={fullTimestamp ?? timestamp}>
          <span className="text-muted-foreground">{timestamp}</span>
        </SharedTooltipTrigger>
      ) : null}
      {showCopy ? (
        <SharedTooltipTrigger label={activeCopyLabel}>
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={activeCopyLabel}
            onClick={onCopy}
          >
            {copied ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
          </Button>
        </SharedTooltipTrigger>
      ) : null}
    </div>
  );
});
