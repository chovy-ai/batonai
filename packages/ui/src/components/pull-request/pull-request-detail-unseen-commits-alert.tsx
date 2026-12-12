import { memo } from 'react';
import { TriangleAlert } from '../../icons';
import { Alert } from '../alert/alert';
import { AlertAction } from '../alert/alert-action';
import { AlertDescription } from '../alert/alert-description';
import { Button } from '../button/button';

export interface PullRequestUnseenCommitsAlertProps {
  readonly description: string;
  readonly actionLabel: string;
  readonly disabled?: boolean;
  readonly onLoadNewCommits: () => void;
}

export const PullRequestUnseenCommitsAlert = memo(function PullRequestUnseenCommitsAlert({
  description,
  actionLabel,
  disabled = false,
  onLoadNewCommits,
}: PullRequestUnseenCommitsAlertProps) {
  return (
    <Alert
      variant="warning"
      size="compact"
      className="[&_[data-slot=alert-description]]:text-foreground"
    >
      <TriangleAlert aria-hidden />
      <AlertDescription data-slot="alert-description">{description}</AlertDescription>
      <AlertAction data-slot="alert-action">
        <Button size="xs" variant="outline" disabled={disabled} onClick={onLoadNewCommits}>
          {actionLabel}
        </Button>
      </AlertAction>
    </Alert>
  );
});
