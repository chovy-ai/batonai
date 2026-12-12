import { memo, type ReactNode, use, useId } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Checkbox } from '../checkbox/checkbox';
import { PullRequestDiffStat } from '../pull-request/pull-request-diff-stat';
import { CodeReviewFileViewedContext } from './code-review-file-viewed-context';

export interface CodeReviewFileViewedToggleProps {
  readonly path: string;
  readonly additions?: number;
  readonly deletions?: number;
  readonly stat?: ReactNode;
  readonly viewed?: boolean;
  readonly label?: string;
  readonly onToggle?: (path: string, viewed: boolean, extendRange: boolean) => void;
}

export const CodeReviewFileViewedToggle = memo(function CodeReviewFileViewedToggle({
  path,
  additions = 0,
  deletions = 0,
  stat,
  viewed: viewedProp,
  label: labelProp,
  onToggle,
}: CodeReviewFileViewedToggleProps) {
  const checkboxId = useId();
  const ctx = use(CodeReviewFileViewedContext);
  const viewed = ctx ? ctx.isViewed(path) : Boolean(viewedProp);
  const label = ctx ? ctx.label : (labelProp ?? 'Viewed');
  const enabled = ctx ? ctx.enabled : true;

  const handleCheckedChange = usePersistCallback(
    (checked: boolean, details: { readonly event: Event }) => {
      const extendRange = 'shiftKey' in details.event && details.event.shiftKey === true;
      if (ctx) {
        ctx.onToggleViewed(path, checked === true, extendRange);
      } else {
        onToggle?.(path, checked === true, extendRange);
      }
    },
  );

  const statNode =
    stat ??
    (additions > 0 || deletions > 0 ? (
      <PullRequestDiffStat
        additions={additions}
        deletions={deletions}
        className="font-mono text-2xs"
      />
    ) : null);

  if (!enabled) {
    return <>{statNode}</>;
  }

  return (
    <span className="flex items-center gap-3">
      {statNode}
      <label
        htmlFor={checkboxId}
        data-viewed-toggle=""
        className="flex h-8 w-18 shrink-0 cursor-pointer select-none items-center gap-1.5 text-2xs text-muted-foreground"
      >
        <Checkbox
          id={checkboxId}
          aria-label={label}
          checked={viewed}
          onCheckedChange={handleCheckedChange}
        />
        <span className="@max-xs:hidden">{label}</span>
      </label>
    </span>
  );
});
