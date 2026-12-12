import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, MoreHorizontal, Shield, ShieldCheck, TriangleAlert } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuTrigger } from '../menu/menu-trigger';
import { Spinner } from '../spinner/spinner';
import { classifyWorkItem, getToolCategoryIcon } from '../work-activity/tool-classification';
import { WorkItemJsonBlock } from '../work-activity/work-item-json';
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
  inline: 'ms-7 my-1 rounded-xl border border-border/80 bg-card/90 p-3 dark:bg-surface-raised/90',
  card: 'rounded-2xl border border-border/80 bg-card p-3.5 shadow-composer dark:bg-surface-raised dark:shadow-composer-dark',
} as const;

function renderSessionMenu(disabled: boolean, label: string, onAllowSession: () => void) {
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button variant="outline" size="icon-xs" disabled={disabled} aria-label={label}>
            <MoreHorizontal className="size-3.5" />
          </Button>
        }
      />
      <MenuPopup align="end" side="top">
        <MenuItem disabled={disabled} onClick={onAllowSession}>
          <ShieldCheck className="size-3.5" />
          <span>{label}</span>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

function renderDetachedAlert(warning?: string) {
  return (
    <div
      role="alert"
      className="flex items-center gap-1.5 rounded-lg border border-warning/40 bg-warning-surface/70 px-2.5 py-1.5 text-2xs text-warning-foreground"
    >
      <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
      <span>
        {warning ?? 'Session disconnected — this approval request can no longer be answered.'}
      </span>
    </div>
  );
}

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
    <section
      data-slot="approval-card"
      data-presentation={presentation}
      className={cn('flex flex-col gap-2.5 text-xs', PRESENTATION_CLASSES[presentation])}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ToolIcon className="size-4 shrink-0 text-warning" aria-hidden />
          <span className="font-medium text-foreground">{labels.title}</span>
          <Badge variant="secondary" size="sm">
            {tool}
          </Badge>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {decisions.includes('declined') ? (
            <Button
              variant="outline"
              size="xs"
              disabled={isResponding || detached}
              onClick={handleDecline}
            >
              <span>{labels.decline}</span>
            </Button>
          ) : null}
          {decisions.includes('once') ? (
            <Button size="xs" disabled={isResponding || detached} onClick={handleAllowOnce}>
              {isResponding ? <Spinner className="size-3" /> : null}
              <span>{labels.allowOnce}</span>
            </Button>
          ) : null}
          {decisions.includes('session')
            ? renderSessionMenu(isResponding || detached, labels.allowSession, handleAllowSession)
            : null}
        </div>
      </div>

      {detached ? renderDetachedAlert(labels.detachedWarning) : null}

      {reason ? <p className="text-xs text-muted-foreground">{reason}</p> : null}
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
    </section>
  );
});
