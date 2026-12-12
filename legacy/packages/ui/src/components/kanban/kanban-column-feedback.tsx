import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { LoaderCircle, TriangleAlert } from '../../icons';
import { Button } from '../button/button';
import { KanbanColumnSkeleton } from './kanban-column-skeleton';

export type KanbanColumnFeedbackProps =
  | { status: 'loading' | 'loading-more' | 'complete' }
  | { status: 'error'; onRetry?: () => void };

export const KanbanColumnFeedback = memo(function KanbanColumnFeedback(
  props: KanbanColumnFeedbackProps,
) {
  const t = useTranslator(uiMessages);

  if (props.status === 'loading') {
    return (
      <div role="status" aria-label={t('kanbanLoadingTasks')}>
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
          {t('kanbanLoadingMoreTasks')}
        </>
      )}
      {props.status === 'complete' && t('kanbanAllTasksLoaded')}
      {props.status === 'error' && (
        <>
          <TriangleAlert className="size-3.5 text-destructive" aria-hidden="true" />
          <span>{t('kanbanLoadTasksFailed')}</span>
          {props.onRetry && (
            <Button size="xs" variant="ghost" onClick={props.onRetry}>
              {t('retry')}
            </Button>
          )}
        </>
      )}
    </div>
  );
});
