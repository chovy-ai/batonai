import { usePersistCallback } from '@batonai/ui';
import { KanbanTaskDetail } from '@batonai/ui/components';
import { memo, useEffect, useState } from 'react';
import { KanbanExample } from './kanban-example';

interface KanbanDetailLoadExampleProps {
  initialState: 'loading' | 'error' | 'missing';
}

export const KanbanDetailLoadExample = memo(function KanbanDetailLoadExample({
  initialState,
}: KanbanDetailLoadExampleProps) {
  const [state, setState] = useState<typeof initialState | 'ready' | 'retrying' | 'board'>(
    initialState,
  );
  const back = usePersistCallback(() => setState('board'));
  const retry = usePersistCallback(() => setState('retrying'));
  useEffect(() => {
    if (state === 'retrying') {
      const timer = window.setTimeout(() => setState('ready'), 600);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [state]);

  if (state === 'ready' || state === 'board') {
    return <KanbanExample initialTaskId={state === 'ready' ? 'BTN-121' : undefined} />;
  }
  const id = state === 'missing' ? 'BTN-999' : 'BTN-121';
  return (
    <div className="h-[min(50.75rem,calc(100dvh-3rem))]">
      <h1 className="sr-only">{id} 任务详情</h1>
      {state === 'error' ? (
        <KanbanTaskDetail identifier={id} state="error" onBack={back} onRetry={retry} />
      ) : (
        <KanbanTaskDetail
          identifier={id}
          state={state === 'retrying' ? 'loading' : state}
          onBack={back}
        />
      )}
    </div>
  );
});
