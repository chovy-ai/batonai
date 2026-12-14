import { memo } from 'react';
import { Lock } from '../../icons';
import { Badge } from '../badge/badge';

export interface PullRequestPrivateBadgeProps {
  readonly label?: string;
}

export const PullRequestPrivateBadge = memo(function PullRequestPrivateBadge({
  label = 'Private',
}: PullRequestPrivateBadgeProps) {
  return (
    <Badge size="control" variant="outline">
      <span className="flex items-center gap-1 text-muted-foreground">
        <Lock aria-hidden className="size-3.5" />
        <span>{label}</span>
      </span>
    </Badge>
  );
});
