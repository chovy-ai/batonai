import { memo } from 'react';
import { cn } from '../../lib/cn';

export type WorkspaceConnectionState = 'connecting' | 'connected' | 'disconnected';

export interface WorkspaceConnectionBadgeProps {
  readonly status: WorkspaceConnectionState;
  readonly label: string;
  readonly className?: string;
}

export const WorkspaceConnectionBadge = memo(function WorkspaceConnectionBadge({
  status,
  label,
  className,
}: WorkspaceConnectionBadgeProps) {
  return (
    <div
      data-slot="workspace-connection-badge"
      data-status={status}
      className={cn(
        'flex items-center gap-2 rounded-md px-2 py-1 text-xs text-sidebar-muted-foreground',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'size-2 shrink-0 rounded-full',
          status === 'connected' && 'bg-success',
          status === 'connecting' && 'bg-warning animate-status-pulse',
          status === 'disconnected' && 'bg-destructive',
        )}
      />
      <span className="truncate">{label}</span>
    </div>
  );
});
