import { memo } from 'react';
import { Check, Copy } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface UserMessageFooterProps {
  readonly timestamp?: string;
  readonly fullTimestamp?: string;
  readonly copied: boolean;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly onCopy: () => void;
}

export const UserMessageFooter = memo(function UserMessageFooter({
  timestamp,
  fullTimestamp,
  copied,
  copyLabel,
  copiedLabel,
  onCopy,
}: UserMessageFooterProps) {
  const activeCopyLabel = copied ? copiedLabel : copyLabel;

  return (
    <div className="flex items-center gap-1.5 text-xs tabular-nums opacity-0 transition-opacity duration-200 focus-within:opacity-100 group-hover/user:opacity-100">
      {timestamp ? (
        <SharedTooltipTrigger label={fullTimestamp ?? timestamp}>
          <span className="text-muted-foreground">{timestamp}</span>
        </SharedTooltipTrigger>
      ) : null}
      <SharedTooltipTrigger label={activeCopyLabel}>
        <Button variant="ghost-muted" size="icon-xs" aria-label={activeCopyLabel} onClick={onCopy}>
          {copied ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
        </Button>
      </SharedTooltipTrigger>
    </div>
  );
});
