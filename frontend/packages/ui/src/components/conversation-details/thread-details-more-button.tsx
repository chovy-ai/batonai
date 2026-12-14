import { memo } from 'react';
import { ChevronDown, ChevronUp } from '../../icons';
import { ThreadDetailsControl } from './thread-details-control';
import { THREAD_DETAILS_PANEL_LABEL_CLASS } from './thread-details-styles';

export interface ThreadDetailsMoreButtonProps {
  readonly expanded?: boolean;
  readonly label: string;
  readonly onToggle: () => void;
}

export const ThreadDetailsMoreButton = memo(function ThreadDetailsMoreButton({
  expanded = false,
  label,
  onToggle,
}: ThreadDetailsMoreButtonProps) {
  return (
    <ThreadDetailsControl
      aria-expanded={expanded}
      onClick={onToggle}
      tone="muted"
      className="w-full active:scale-100"
    >
      {expanded ? (
        <ChevronUp aria-hidden className="size-4 shrink-0" />
      ) : (
        <ChevronDown aria-hidden className="size-4 shrink-0" />
      )}
      <span className={THREAD_DETAILS_PANEL_LABEL_CLASS}>{label}</span>
    </ThreadDetailsControl>
  );
});
