import { usePersistCallback } from '@batonai/ui';
import { Button, Empty, EmptyState, RunStatus, Tabs, toast } from '@batonai/ui/components';
import { Inbox, Plus } from '@batonai/ui/icons';
import { useRef, useState } from 'react';

export function FeedbackListExamples() {
  const [hasTask, setHasTask] = useState(false);
  const [filtered, setFiltered] = useState(true);
  const [needsAttention, setNeedsAttention] = useState(true);
  const filter = useRef<HTMLButtonElement>(null);
  const reviewStatus = useRef<HTMLParagraphElement>(null);
  const focusTaskAction = useRef(false);
  const archiveToast = useRef<ReturnType<typeof toast.success>>(undefined);

  const taskAction = usePersistCallback((button: HTMLButtonElement | null) => {
    if (button && focusTaskAction.current) {
      button.focus();
      focusTaskAction.current = false;
    }
  });

  const updateTask = (present: boolean) => {
    focusTaskAction.current = true;
    setHasTask(present);
  };

  const create = () => {
    if (archiveToast.current !== undefined) {
      toast.dismiss(archiveToast.current);
      archiveToast.current = undefined;
    }
    updateTask(true);
  };
  const archive = () => {
    updateTask(false);
    archiveToast.current = toast.success('已归档任务', {
      action: {
        label: '撤销',
        onClick: () => {
          archiveToast.current = undefined;
          updateTask(true);
        },
      },
    });
  };
  const clearFilter = () => {
    setFiltered(false);
    filter.current?.focus();
  };
  const confirm = () => {
    setNeedsAttention(false);
    reviewStatus.current?.focus();
  };

  return (
    <div className="catalog-panel-flow grid min-w-0 @min-[42rem]:grid-cols-2">
      <section className="min-w-0 border-b border-(--baton-border-divider) pb-3 @min-[42rem]:border-b-0 @min-[42rem]:pe-3">
        <div className="border-b border-(--baton-border-divider) pb-2">
          <h3 className="flex min-h-(--baton-control-height-sm) items-center text-label font-medium">
            工作区任务
          </h3>
        </div>
        {hasTask ? (
          <div className="flex flex-wrap items-center gap-3 border-b border-(--baton-border-divider) py-2">
            <span className="min-w-0 grow text-body wrap-anywhere">检查构建结果</span>
            <Button
              ref={taskAction}
              variant="ghost"
              size="sm"
              onClick={archive}
              aria-description="检查构建结果"
            >
              归档任务
            </Button>
          </div>
        ) : (
          <EmptyState
            title="暂无任务"
            action={
              <Button ref={taskAction} size="sm" onClick={create}>
                <Plus aria-hidden="true" />
                创建任务
              </Button>
            }
          />
        )}
      </section>
      <section className="min-w-0 border-(--baton-border-divider) pt-3 @min-[42rem]:border-s @min-[42rem]:ps-3 @min-[42rem]:pt-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--baton-border-divider) pb-2">
          <h3 className="text-label font-medium">运行列表</h3>
          <Button
            ref={filter}
            variant={filtered ? 'selected' : 'outline'}
            size="sm"
            aria-pressed={filtered}
            onClick={() => setFiltered((value) => !value)}
          >
            只看失败
          </Button>
        </div>
        {filtered ? (
          <EmptyState
            kind="no-results"
            title="没有失败的运行"
            action={
              <Button variant="outline" size="sm" onClick={clearFilter}>
                清除筛选
              </Button>
            }
          />
        ) : (
          <div
            className="flex flex-wrap items-center gap-3 border-b border-(--baton-border-divider) py-2"
            role="status"
          >
            <span className="min-w-0 grow text-body wrap-anywhere">构建桌面客户端</span>
            <RunStatus status="completed" />
          </div>
        )}
      </section>
      <div className="min-w-0 border-t border-(--baton-border-divider) pt-2 @min-[42rem]:col-span-2">
        <Tabs
          label="运行详情"
          defaultValue="logs"
          items={[
            {
              value: 'logs',
              label: '日志',
              content: <Empty density="inline" title="暂无日志" icon={<Inbox />} />,
            },
            {
              value: 'review',
              label: '构建结果',
              needsAttention,
              content: (
                <div className="flex flex-wrap items-center gap-3">
                  <p ref={reviewStatus} role="status" tabIndex={-1}>
                    {needsAttention ? '构建产物等待确认。' : '构建产物已确认。'}
                  </p>
                  {needsAttention && (
                    <Button size="sm" onClick={confirm}>
                      确认构建产物
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
