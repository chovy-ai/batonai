import { memo } from 'react';
import { LoaderCircle, TriangleAlert } from '../../icons';
import { Button } from '../button/button';
import { KanbanColumnSkeleton } from './kanban-column-skeleton';

export type KanbanColumnFeedbackProps =
  | { status: 'loading' | 'loading-more' | 'complete' }
  | { status: 'error'; onRetry?: () => void };

export const KanbanColumnFeedback = memo(function KanbanColumnFeedback(
  props: KanbanColumnFeedbackProps,
) {
  if (props.status === 'loading') {
    return (
      <div role="status" aria-label="正在加载任务">
        <KanbanColumnSkeleton cards={2} />
      </div>
    );
  }
  return (
    <div
      role="status"
      className="flex min-h-10 flex-wrap items-center justify-center gap-2 px-2 py-2 text-caption text-muted-foreground"
    >
      {props.status === 'loading-more' && (
        <>
          <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
          正在加载更多任务
        </>
      )}
      {props.status === 'complete' && '已显示全部任务'}
      {props.status === 'error' && (
        <>
          <TriangleAlert className="size-3.5 text-destructive" aria-hidden="true" />
          <span>任务加载失败</span>
          {props.onRetry && (
            <Button size="xs" variant="ghost" onClick={props.onRetry}>
              重试
            </Button>
          )}
        </>
      )}
    </div>
  );
});
