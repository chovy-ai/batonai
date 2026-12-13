import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, Shield } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { classifyWorkItem, getToolCategoryIcon } from '../work-activity/tool-classification';
import { WorkItemJsonBlock } from '../work-activity/work-item-json';
import { ApprovalCardActions } from './approval-card-actions';
import { ApprovalText } from './approval-text';

export interface ApprovalCardLabels {
  readonly title: string;
  readonly allowOnce: string;
  readonly allowSession: string;
  readonly decline: string;
  readonly detachedWarning?: string;
  readonly detailsToggle?: string;
}

export interface ApprovalCardProps {
  readonly interactionId: string;
  readonly tool: string;
  readonly command?: string;
  readonly cwd?: string;
  readonly paths?: readonly string[];
  readonly reason?: string;
  readonly input?: unknown;
  readonly decisions?: readonly ('once' | 'session' | 'declined')[];
  readonly isResponding?: boolean;
  readonly detached?: boolean;
  readonly presentation?: 'card' | 'inline' | 'composer';
  readonly labels: ApprovalCardLabels;
  readonly onApprove: (interactionId: string, scope: 'once' | 'session') => void;
  readonly onDecline: (interactionId: string) => void;
}

const DEFAULT_DECISIONS: readonly ('once' | 'session' | 'declined')[] = [
  'once',
  'session',
  'declined',
];
const EMPTY_PATHS: readonly string[] = [];

const PRESENTATION_CLASSES = {
  composer: 'px-3.5 py-2.5',
  inline: 'my-1.5 rounded-xl border border-border/60 bg-card p-3',
  card: 'rounded-2xl border border-border/80 bg-card p-3.5 shadow-composer dark:bg-surface-raised dark:shadow-composer-dark',
} as const;

export const ApprovalCard = memo(function ApprovalCard({
  interactionId,
  tool,
  command,
  cwd,
  paths = EMPTY_PATHS,
  reason,
  input,
  decisions = DEFAULT_DECISIONS,
  isResponding = false,
  detached = false,
  presentation = 'card',
  labels,
  onApprove,
  onDecline,
}: ApprovalCardProps) {
  const [showInput, setShowInput] = useState(false);
  const handleAllowOnce = usePersistCallback(() => onApprove(interactionId, 'once'));
  const handleAllowSession = usePersistCallback(() => onApprove(interactionId, 'session'));
  const handleDecline = usePersistCallback(() => onDecline(interactionId));
  const toggleInput = usePersistCallback(() => setShowInput((prev) => !prev));

  const category = classifyWorkItem({ tool });
  const ToolIcon = category === 'other' ? Shield : getToolCategoryIcon(category);
  const hasInput = input !== undefined && input !== null;

  return (
    <div
      data-slot="approval-card"
      data-presentation={presentation}
      className={cn('flex min-w-0 flex-col gap-2.5 text-xs', PRESENTATION_CLASSES[presentation])}
    >
      <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <ToolIcon className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="min-w-0 wrap-anywhere text-sm font-medium text-foreground">
              {labels.title}
            </span>
            {tool ? (
              <span className="min-w-0 truncate text-xs text-muted-foreground">{tool}</span>
            ) : null}
          </div>
        </div>
      </div>

      {command ? <ApprovalText text={command} label={tool} /> : null}
      {cwd ? <div className="font-mono text-2xs text-muted-foreground">{cwd}</div> : null}

      {paths.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {paths.map((item) => (
            <Badge key={item} variant="secondary" size="sm">
              {item}
            </Badge>
          ))}
        </div>
      ) : null}

      {reason ? (
        <p className="wrap-anywhere text-xs text-muted-foreground select-text">{reason}</p>
      ) : null}

      {hasInput ? (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            aria-expanded={showInput}
            onClick={toggleInput}
            className="inline-flex cursor-pointer items-center gap-1 self-start text-2xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronRight
              className={cn('size-3 transition-transform', showInput && 'rotate-90')}
              aria-hidden
            />
            <span>{labels.detailsToggle ?? 'Parameters'}</span>
          </button>
          {showInput ? <WorkItemJsonBlock value={input} /> : null}
        </div>
      ) : null}

      <ApprovalCardActions
        decisions={decisions}
        isResponding={isResponding}
        detached={detached}
        labels={labels}
        onDecline={handleDecline}
        onAllowOnce={handleAllowOnce}
        onAllowSession={handleAllowSession}
      />
    </div>
  );
});
