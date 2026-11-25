import { memo, type ReactNode, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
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
  const t = useTranslator(uiMessages);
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
      aria-label={t('kanbanTaskDetailRegion', { identifier })}
      data-slot="kanban-task-detail"
      className="flex h-full min-h-0 min-w-0 flex-col"
    >
      <DetailLayout
        header={header}
        headerPlacement="content"
        readingSpacing="roomy"
        bodyAlignment={failed ? 'center' : 'start'}
        defaultInspectorWidth={320}
        inspectorTitle={t('kanbanTaskProperties')}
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
              title={t('kanbanTaskDetailLoadFailed')}
              icon={<TriangleAlert />}
              action={
                <Button size="sm" variant="outline" onClick={props.onRetry}>
                  {t('retry')}
                </Button>
              }
            />
          </div>
        )}
        {state === 'missing' && (
          <Empty
            title={t('kanbanTaskNotFound')}
            description={t('kanbanTaskNotFoundDescription')}
            icon={<FileQuestion />}
            action={
              <Button size="sm" variant="outline" onClick={onBack}>
                {t('kanbanBackToBoard')}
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
  const t = useTranslator(uiMessages);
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
        <Button size="icon-sm" variant="ghost" aria-label={t('kanbanBackToBoard')} onClick={onBack}>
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
              aria-label={t('kanbanToggleInspector')}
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
