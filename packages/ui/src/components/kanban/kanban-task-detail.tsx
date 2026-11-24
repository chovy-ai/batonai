import { memo, type ReactNode, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  ArrowLeft,
  FileQuestion,
  PanelRightClose,
  PanelRightOpen,
  TriangleAlert,
} from '../../icons';
import { Button } from '../button/button';
import { type DetailHeaderControls, DetailLayout } from '../detail-layout/detail-layout';
import { Empty } from '../empty/empty';
import { PageHeader } from '../page-header/page-header';
import { KanbanTaskDetailSkeleton } from './kanban-task-detail-skeleton';

const emptyBreadcrumbs = [] as const;

interface KanbanTaskDetailBase {
  identifier: string;
  onBack: () => void;
}

export type KanbanTaskDetailProps = KanbanTaskDetailBase &
  (
    | {
        state: 'ready';
        title: string;
        inspector: ReactNode;
        actions?: ReactNode;
        children: ReactNode;
      }
    | { state: 'loading' | 'missing' }
    | { state: 'error'; onRetry: () => void }
  );

/** Full-page task detail. The caller owns the document, property values and navigation. */
export const KanbanTaskDetail = memo(function KanbanTaskDetail(props: KanbanTaskDetailProps) {
  const { identifier, onBack, state } = props;
  const ready = state === 'ready';
  const title = ready ? `${identifier} ${props.title}` : identifier;
  const actions = ready ? props.actions : undefined;
  const failed = state === 'error' || state === 'missing';
  const header = useMemo(
    () => (controls: DetailHeaderControls) => (
      <TaskDetailHeader
        title={title}
        onBack={onBack}
        controls={ready ? controls : undefined}
        actions={actions}
      />
    ),
    [title, onBack, ready, actions],
  );

  return (
    <section
      aria-label={`任务详情 ${identifier}`}
      data-slot="kanban-task-detail"
      className="flex h-full min-h-0 min-w-0 flex-col"
    >
      <DetailLayout
        header={header}
        headerPlacement="content"
        readingSpacing="roomy"
        bodyAlignment={failed ? 'center' : 'start'}
        defaultInspectorWidth={320}
        inspectorTitle="任务属性"
        inspector={
          ready ? (
            props.inspector
          ) : state === 'loading' ? (
            <KanbanTaskDetailSkeleton part="inspector" />
          ) : undefined
        }
      >
        {state === 'ready' && props.children}
        {state === 'loading' && <KanbanTaskDetailSkeleton part="document" />}
        {state === 'error' && (
          <div role="alert">
            <Empty
              title="任务详情加载失败"
              icon={<TriangleAlert />}
              action={
                <Button size="sm" variant="outline" onClick={props.onRetry}>
                  重试
                </Button>
              }
            />
          </div>
        )}
        {state === 'missing' && (
          <Empty
            title="未找到该任务"
            description="任务可能已删除，或当前无法访问。"
            icon={<FileQuestion />}
            action={
              <Button size="sm" variant="outline" onClick={onBack}>
                返回看板
              </Button>
            }
          />
        )}
      </DetailLayout>
    </section>
  );
});

const TaskDetailHeader = memo(function TaskDetailHeader({
  title,
  actions,
  controls,
  onBack,
}: {
  title: string;
  actions?: ReactNode;
  controls?: DetailHeaderControls;
  onBack: () => void;
}) {
  const toggle = usePersistCallback(() => {
    if (controls) {
      controls.setInspectorOpen(!controls.inspectorOpen);
    }
  });
  return (
    <PageHeader
      variant="detail"
      breadcrumbs={emptyBreadcrumbs}
      title={title}
      leading={
        <Button size="icon-sm" variant="ghost" aria-label="返回看板" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
        </Button>
      }
      actions={
        controls && (
          <>
            {actions}
            <Button
              size="icon-sm"
              variant={controls.inspectorOpen ? 'selected' : 'ghost'}
              aria-label="切换属性面板"
              aria-expanded={controls.inspectorOpen}
              onClick={toggle}
            >
              {controls.inspectorOpen ? (
                <PanelRightClose aria-hidden="true" />
              ) : (
                <PanelRightOpen aria-hidden="true" />
              )}
            </Button>
          </>
        )
      }
    />
  );
});
