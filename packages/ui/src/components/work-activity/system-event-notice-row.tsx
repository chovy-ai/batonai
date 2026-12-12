import { memo } from 'react';
import { Check, CircleAlert, CircleStop, Copy } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface SystemEventNoticeRowProps {
  readonly kind: 'error' | 'interrupted';
  readonly title: string;
  readonly detail?: string;
  readonly highlighted: boolean;
  readonly copied: boolean;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly onCopy: () => void;
}

export const SystemEventNoticeRow = memo(function SystemEventNoticeRow({
  kind,
  title,
  detail,
  highlighted,
  copied,
  copyLabel,
  copiedLabel,
  onCopy,
}: SystemEventNoticeRowProps) {
  if (kind === 'interrupted') {
    return (
      <div
        data-slot="system-event-row"
        data-event-kind="interrupted"
        className={cn(
          'flex min-h-6 min-w-0 items-start gap-1.5 rounded-md px-0.5 py-0.5 text-sm leading-relaxed text-secondary-label',
          highlighted && 'bg-accent/40 ring-1 ring-ring',
        )}
      >
        <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
          <CircleStop className="size-4 text-icon-muted" />
        </span>
        <span className="min-w-0 flex-1 wrap-anywhere">
          <span>{title}</span>
          {detail ? <span className="whitespace-pre-wrap opacity-70">{` ${detail}`}</span> : null}
        </span>
      </div>
    );
  }

  return (
    <div
      role="alert"
      data-slot="system-event-row"
      data-event-kind="error"
      className={cn(
        'flex min-h-6 min-w-0 items-start gap-1.5 rounded-md px-0.5 py-0.5 text-sm leading-relaxed text-error-foreground',
        highlighted && 'bg-accent/40 ring-1 ring-ring',
      )}
    >
      <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
        <CircleAlert className="size-4 text-destructive" />
      </span>
      <div className="min-w-0 flex-1 wrap-anywhere select-text">
        <span className="font-medium text-error-foreground">{title}</span>
        {detail ? (
          <span className="whitespace-pre-wrap text-error-foreground/85">{` ${detail}`}</span>
        ) : null}
      </div>
      <Button
        variant="ghost-muted"
        size="xs"
        aria-label={copied ? copiedLabel : copyLabel}
        onClick={onCopy}
        className="h-6 shrink-0 gap-1 px-1.5 text-2xs"
      >
        {copied ? (
          <Check className="size-3" aria-hidden />
        ) : (
          <Copy className="size-3" aria-hidden />
        )}
        <span>{copied ? copiedLabel : copyLabel}</span>
      </Button>
    </div>
  );
});
