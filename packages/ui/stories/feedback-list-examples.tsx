import { Badge, Button, Empty, EmptyState, Tabs, toast } from '@batonai/ui/components';
import { Inbox, Plus } from '@batonai/ui/icons';
import { useState } from 'react';

const archiveToastId = 'feedback-archive';

export function FeedbackListExamples() {
  const [hasTask, setHasTask] = useState(false);
  const [filtered, setFiltered] = useState(true);
  const [needsAttention, setNeedsAttention] = useState(true);

  const create = () => {
    toast.dismiss(archiveToastId);
    setHasTask(true);
  };
  const archive = () => {
    setHasTask(false);
    toast.success('已归档任务', {
      id: archiveToastId,
      action: { label: '撤销', onClick: () => setHasTask(true) },
    });
  };

  return (
    <div className="grid min-w-0 gap-3 @min-[42rem]:grid-cols-2">
      <section className="min-w-0 rounded-lg border border-border bg-card">
        <h3 className="border-b border-border p-3 text-label font-semibold">工作区任务</h3>
        {hasTask ? (
          <div className="flex flex-wrap items-center gap-3 p-3">
            <span className="grow text-label" role="status">
              检查构建结果
            </span>
            <Button variant="ghost" size="sm" onClick={archive}>
              归档任务
            </Button>
          </div>
        ) : (
          <EmptyState
            title="暂无任务"
            action={
              <Button size="sm" onClick={create}>
                <Plus aria-hidden="true" />
                创建任务
              </Button>
            }
          />
        )}
      </section>
      <section className="min-w-0 rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
          <h3 className="text-label font-semibold">运行列表</h3>
          <Button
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
              <Button variant="outline" size="sm" onClick={() => setFiltered(false)}>
                清除筛选
              </Button>
            }
          />
        ) : (
          <div className="flex flex-wrap items-center gap-3 p-3" role="status">
            <span className="grow text-label">构建桌面客户端</span>
            <Badge variant="success">已完成</Badge>
          </div>
        )}
      </section>
      <div className="min-w-0 rounded-lg border border-border bg-card px-3 pt-2 @min-[42rem]:col-span-2">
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
                  <p role="status">{needsAttention ? '构建产物等待确认。' : '构建产物已确认。'}</p>
                  {needsAttention && (
                    <Button size="sm" onClick={() => setNeedsAttention(false)}>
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
