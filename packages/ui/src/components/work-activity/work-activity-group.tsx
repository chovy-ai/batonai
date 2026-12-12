import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { CheckCircle2, ChevronDown, ChevronRight, CircleAlert } from '../../icons';
import { cn } from '../../lib/cn';
import { Spinner } from '../spinner/spinner';
import { WorkItemRow, type WorkItemView } from './work-item-row';

export interface WorkActivityGroupProps {
  readonly summary: string;
  readonly status: 'in_progress' | 'completed' | 'failed' | 'declined' | 'cancelled';
  readonly items: readonly WorkItemView[];
  readonly highlighted?: boolean;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
}

export const WorkActivityGroup = memo(function WorkActivityGroup({
  summary,
  status,
  items,
  highlighted = false,
  onPreviewImage,
}: WorkActivityGroupProps) {
  const [expanded, setExpanded] = useState(status === 'in_progress');
  const toggleExpanded = usePersistCallback(() => setExpanded((prev) => !prev));

  return (
    <section
      data-slot="work-activity-group"
      className={cn(
        'flex flex-col rounded-xl border border-border/80 bg-card/60',
        highlighted && 'ring-2 ring-ring',
      )}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={toggleExpanded}
        className="flex items-center gap-2 px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        {status === 'in_progress' ? (
          <Spinner className="size-3.5 shrink-0 text-primary" />
        ) : status === 'failed' ? (
          <CircleAlert className="size-3.5 shrink-0 text-destructive" aria-hidden />
        ) : (
          <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-hidden />
        )}
        <span className="min-w-0 flex-1 truncate font-medium text-foreground">{summary}</span>
        {expanded ? (
          <ChevronDown className="size-3.5 shrink-0" aria-hidden />
        ) : (
          <ChevronRight className="size-3.5 shrink-0" aria-hidden />
        )}
      </button>

      {expanded ? (
        <div className="flex flex-col gap-1.5 border-t border-border/60 p-2">
          {items.map((item) => (
            <WorkItemRow key={item.id} item={item} onPreviewImage={onPreviewImage} />
          ))}
        </div>
      ) : null}
    </section>
  );
});
