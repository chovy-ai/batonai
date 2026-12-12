import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, MessageCircle, ShieldCheck, ShieldOff } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';

export interface ResolvedAnswerEntry {
  readonly question: string;
  readonly header?: string;
  readonly answers: readonly string[];
}

export interface ResolvedInteractionRowProps {
  readonly kind: 'approval' | 'question';
  readonly status: 'approved' | 'declined' | 'answered' | 'cancelled';
  readonly summary: string;
  readonly statusLabel?: string;
  readonly preview?: string;
  readonly command?: string;
  readonly qaEntries?: readonly ResolvedAnswerEntry[];
  readonly highlighted?: boolean;
}

const EMPTY_QA: readonly ResolvedAnswerEntry[] = [];

export const ResolvedInteractionRow = memo(function ResolvedInteractionRow({
  kind,
  status,
  summary,
  statusLabel,
  preview,
  command,
  qaEntries = EMPTY_QA,
  highlighted = false,
}: ResolvedInteractionRowProps) {
  const [expanded, setExpanded] = useState(false);
  const toggleExpanded = usePersistCallback(() => setExpanded((prev) => !prev));

  const hasDetail = Boolean(command || qaEntries.length > 0);
  const isApproved = status === 'approved' || status === 'answered';
  const badgeText = statusLabel ?? status;

  return (
    <div
      data-slot="resolved-interaction-row"
      data-interaction-status={status}
      className={cn('min-w-0 py-0.5', highlighted && 'rounded-md bg-accent/40 ring-1 ring-ring')}
    >
      <button
        type="button"
        disabled={!hasDetail}
        aria-expanded={hasDetail ? expanded : undefined}
        onClick={hasDetail ? toggleExpanded : undefined}
        className={cn(
          'group/resolved flex min-h-6 w-full items-center gap-1.5 rounded-md px-0.5 py-0.5 text-left text-xs select-none transition-colors',
          hasDetail && 'cursor-pointer hover:bg-accent/40',
        )}
      >
        <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
          {kind === 'question' ? (
            <MessageCircle className="size-3.5 text-icon-muted" />
          ) : isApproved ? (
            <ShieldCheck className="size-3.5 text-success" />
          ) : (
            <ShieldOff className="size-3.5 text-tool-error-icon/60" />
          )}
        </span>

        <span className="min-w-0 truncate font-medium text-secondary-label group-hover/resolved:text-foreground">
          {summary}
        </span>

        {preview ? (
          <span className="min-w-0 flex-1 truncate text-muted-foreground">{`· ${preview}`}</span>
        ) : (
          <span className="flex-1" />
        )}

        <Badge variant="outline" size="sm" className="shrink-0 text-2xs">
          {badgeText}
        </Badge>

        {hasDetail ? (
          <ChevronRight
            aria-hidden
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground/60 transition-transform',
              expanded && 'rotate-90',
            )}
          />
        ) : null}
      </button>

      {expanded && hasDetail ? (
        <div className="ms-7 mt-1 mb-1.5 flex flex-col gap-2 rounded-lg border border-border/60 bg-secondary/40 px-3 py-2 text-xs select-text dark:bg-input/20">
          {command ? (
            <pre className="overflow-x-auto font-mono text-2xs text-foreground">
              <code>{command}</code>
            </pre>
          ) : null}
          {qaEntries.map((entry, index) => (
            <div key={`${index}:${entry.question}`} className="flex flex-col gap-0.5">
              <div className="text-2xs font-medium text-muted-foreground">
                {entry.header ? `${entry.header} · ${entry.question}` : entry.question}
              </div>
              <div className="text-xs text-foreground">
                {entry.answers.length > 0 ? entry.answers.join(', ') : '—'}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
});
