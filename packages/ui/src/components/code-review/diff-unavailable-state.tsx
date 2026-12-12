import { memo } from 'react';
import { FileCode2 } from '../../icons';
import { Badge } from '../badge/badge';

export interface DiffUnavailableStateProps {
  readonly path?: string;
  readonly title: string;
  readonly description: string;
  readonly statusBadge?: string;
}

export const DiffUnavailableState = memo(function DiffUnavailableState({
  path,
  title,
  description,
  statusBadge,
}: DiffUnavailableStateProps) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3 text-xs">
      {path ? (
        <div className="flex items-center gap-2 font-mono text-foreground">
          <FileCode2 aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{path}</span>
          {statusBadge ? (
            <Badge size="sm" variant="secondary">
              {statusBadge}
            </Badge>
          ) : null}
        </div>
      ) : null}
      <p className="font-medium text-foreground">{title}</p>
      <p className="text-muted-foreground">{description}</p>
    </div>
  );
});
