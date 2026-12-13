import { memo } from 'react';
import { cn } from '../../lib/cn';
import type { SafePolygonSide } from '../../lib/safe-polygon';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipPopup } from '../tooltip/tooltip-popup';
import { TooltipTrigger } from '../tooltip/tooltip-trigger';

export type WorkspaceConnectionState =
  | 'connected'
  | 'connecting'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export interface WorkspaceConnectionBadgeProps {
  readonly status: WorkspaceConnectionState;
  readonly label: string;
  readonly tooltip?: string;
  readonly tooltipSide?: SafePolygonSide;
  readonly className?: string;
}

function connectionDotClassName(status: WorkspaceConnectionState): string {
  switch (status) {
    case 'connected':
      return 'bg-success';
    case 'connecting':
    case 'reconnecting':
      return 'bg-warning';
    case 'error':
      return 'bg-destructive';
    case 'disconnected':
      return 'bg-muted-foreground/40';
  }
}

export const WorkspaceConnectionBadge = memo(function WorkspaceConnectionBadge({
  status,
  label,
  tooltip,
  tooltipSide = 'top',
  className,
}: WorkspaceConnectionBadgeProps) {
  const showPing = status === 'connecting' || status === 'reconnecting';
  const badge = (
    <div
      data-slot="workspace-connection-badge"
      data-status={status}
      role="status"
      aria-live="polite"
      tabIndex={tooltip ? 0 : undefined}
      className={cn(
        'inline-flex max-w-full items-center gap-2 rounded-md px-2 py-1 text-xs',
        status === 'error' ? 'text-destructive-foreground' : 'text-sidebar-muted-foreground',
        tooltip &&
          'cursor-help outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        className,
      )}
    >
      <span aria-hidden className="relative flex size-3 shrink-0 items-center justify-center">
        {showPing ? (
          <span className="absolute inline-flex size-full rounded-full bg-warning/60 motion-safe:animate-status-ping" />
        ) : null}
        <span
          className={cn('relative inline-flex size-2 rounded-full', connectionDotClassName(status))}
        />
      </span>
      <span className="truncate">{label}</span>
    </div>
  );

  if (!tooltip) {
    return badge;
  }

  return (
    <Tooltip>
      <TooltipTrigger delay={250} render={badge} />
      <TooltipPopup side={tooltipSide} className="whitespace-pre-wrap">
        {tooltip}
      </TooltipPopup>
    </Tooltip>
  );
});
