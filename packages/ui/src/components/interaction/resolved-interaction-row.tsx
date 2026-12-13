import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, MessageCircle, ShieldCheck, ShieldOff } from '../../icons';
import { cn } from '../../lib/cn';
import { WorkLogDetails } from '../work-activity/work-log-details';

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

function renderResolvedIcon(kind: 'approval' | 'question', isApproved: boolean) {
  if (kind === 'question') {
    return <MessageCircle className="size-4 text-icon-muted" />;
  }
  return isApproved ? (
    <ShieldCheck className="size-4 text-icon-muted" />
  ) : (
    <ShieldOff className="size-4 text-tool-error-icon/60" />
  );
}

function renderResolvedDetails(
  command: string | undefined,
  qaEntries: readonly ResolvedAnswerEntry[],
) {
  return (
    <WorkLogDetails kind="panel">
      <div className="flex flex-col gap-2 text-sm select-text">
        {command ? (
          <pre className="overflow-x-auto whitespace-pre-wrap wrap-anywhere font-mono text-xs leading-5 text-muted-foreground">
            <code>{command}</code>
          </pre>
        ) : null}
        {qaEntries.map((entry, index) => (
          <div key={`${index}:${entry.question}`} className="flex flex-col gap-1">
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
              {entry.header ? `${entry.header} · ${entry.question}` : entry.question}
            </p>
            <p className="ms-3 whitespace-pre-wrap text-sm text-muted-foreground">
              {entry.answers.length > 0 ? entry.answers.join(', ') : '—'}
            </p>
          </div>
        ))}
      </div>
    </WorkLogDetails>
  );
}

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
  const showStatusText = !isApproved && Boolean(statusLabel ?? status);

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
          'group/resolved flex min-h-6 w-full items-center gap-1.5 rounded-md px-0.5 py-0.5 text-left text-sm leading-relaxed select-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70',
          hasDetail && 'cursor-pointer',
        )}
      >
        <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
          {renderResolvedIcon(kind, isApproved)}
        </span>

        <span className="min-w-0 truncate text-secondary-label group-hover/resolved:text-foreground">
          {summary}
        </span>

        {preview ? (
          <span
            className={cn(
              'min-w-0 flex-1 truncate',
              kind === 'question' && isApproved && !expanded
                ? 'text-foreground'
                : 'text-muted-foreground',
            )}
          >
            {preview}
          </span>
        ) : (
          <span className="flex-1" />
        )}

        {showStatusText ? (
          <span className="shrink-0 text-xs text-muted-foreground">{statusLabel ?? status}</span>
        ) : null}

        {hasDetail ? (
          <span
            aria-hidden
            className={cn(
              'flex size-4 shrink-0 items-center justify-center',
              !expanded &&
                'opacity-0 transition-opacity pointer-coarse:opacity-100 group-hover/resolved:opacity-100 group-focus-within/resolved:opacity-100',
            )}
          >
            <ChevronRight
              className={cn(
                'size-3 shrink-0 text-icon-muted opacity-70 transition-transform duration-200',
                expanded && 'rotate-90',
              )}
            />
          </span>
        ) : null}
      </button>

      {expanded && hasDetail ? renderResolvedDetails(command, qaEntries) : null}
    </div>
  );
});
