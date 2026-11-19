import {
  Alert,
  Badge,
  Button,
  Empty,
  EmptyState,
  Field,
  Select,
  Skeleton,
  Spinner,
  Toaster,
  toast,
} from '@batonai/ui/components';
import { Inbox, Plus, RefreshCw } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef, useState } from 'react';
import { ComponentWorkbench, WorkbenchMatrix } from './component-workbench';

const meta = { title: 'Components/Feedback', tags: ['catalog'] } satisfies Meta;
export default meta;

const variants = [
  { value: 'info', label: '消息', title: '正在重新连接', description: '已有内容仍可查看。' },
  {
    value: 'success',
    label: '成功',
    title: '本地服务已连接',
    description: '可以继续创建和运行任务。',
  },
  {
    value: 'warning',
    label: '提醒',
    title: '部分任务需要处理',
    description: '打开任务查看待确认事项。',
  },
  {
    value: 'destructive',
    label: '错误',
    title: '无法连接本地服务',
    description: '检查本地服务是否已启动，然后重试。',
  },
] as const;

function LoadingRows() {
  return (
    <section className="grid gap-2" aria-busy="true" aria-label="正在加载任务">
      <Skeleton shape="row" />
      <Skeleton shape="row" />
      <Skeleton shape="row" />
    </section>
  );
}

function EmptyScenario() {
  const [task, setTask] = useState(false);
  const [filtered, setFiltered] = useState(false);
  const archive = () => {
    setTask(false);
    toast.success('已归档任务', { action: { label: '撤销', onClick: () => setTask(true) } });
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
        <strong className="text-label">工作区任务</strong>
        <Button
          variant={filtered ? 'accent' : 'outline'}
          size="sm"
          aria-pressed={filtered}
          disabled={!task}
          onClick={() => setFiltered(!filtered)}
        >
          只看失败任务
        </Button>
      </div>
      {!task ? (
        <EmptyState
          title="暂无任务"
          description="创建一项任务来开始。"
          action={
            <Button size="sm" onClick={() => setTask(true)}>
              <Plus aria-hidden="true" />
              创建任务
            </Button>
          }
        />
      ) : filtered ? (
        <EmptyState
          kind="no-results"
          title="没有匹配的任务"
          action={
            <Button variant="outline" size="sm" onClick={() => setFiltered(false)}>
              清除筛选
            </Button>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3 p-3">
          <span className="grow text-label">检查构建结果</span>
          <Badge variant="success">已完成</Badge>
          <Button variant="ghost" size="sm" onClick={archive}>
            归档任务
          </Button>
        </div>
      )}
    </div>
  );
}

function FeedbackWorkbench() {
  const [variant, setVariant] = useState('destructive');
  const [connecting, setConnecting] = useState(false);
  const [revision, setRevision] = useState(0);
  const retryTimer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(retryTimer.current), []);
  const current = variants.find((item) => item.value === variant) ?? variants[3];
  const retry = () => {
    setConnecting(true);
    retryTimer.current = window.setTimeout(() => {
      setConnecting(false);
      setVariant('success');
    }, 650);
  };
  const reset = () => {
    window.clearTimeout(retryTimer.current);
    setVariant('destructive');
    setConnecting(false);
    toast.dismiss();
    setRevision((value) => value + 1);
  };

  return (
    <>
      <Toaster />
      <ComponentWorkbench
        title="状态与反馈"
        description="查看连接、请求、加载和空内容在页面上的不同反馈位置。"
        source="Alert · Toast · Skeleton · Empty"
        status={connecting ? '正在重新连接…' : current.title}
        onReset={reset}
        preview={
          <Alert
            variant={connecting ? 'info' : current.value}
            title={connecting ? '正在重新连接' : current.title}
            announce={!connecting && current.value === 'destructive'}
            action={
              current.value === 'destructive' && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={connecting}
                  aria-busy={connecting}
                  onClick={retry}
                >
                  {connecting ? <Spinner size="sm" /> : <RefreshCw aria-hidden="true" />}
                  {connecting ? '连接中…' : '重新连接'}
                </Button>
              )
            }
          >
            {connecting ? '已有内容仍可查看。' : current.description}
          </Alert>
        }
        inspector={
          <>
            <Field label="横幅状态">
              {(control) => (
                <Select
                  {...control}
                  options={variants}
                  value={variant}
                  onValueChange={setVariant}
                  disabled={connecting}
                />
              )}
            </Field>
            <Button
              variant="outline"
              size="sm"
              onClick={() => toast.error('无法保存设置', { description: '检查连接后重试。' })}
            >
              触发错误通知
            </Button>
          </>
        }
        matrix={
          <WorkbenchMatrix
            examples={[
              { label: '信息', sample: <Alert title="等待连接" /> },
              { label: '成功', sample: <Alert variant="success" title="已保存设置" /> },
              { label: '提醒', sample: <Alert variant="warning" title="1 次运行等待处理" /> },
              { label: '错误', sample: <Alert variant="destructive" title="无法加载任务" /> },
              { label: '列表加载', sample: <LoadingRows /> },
              {
                label: '区块内没有内容',
                sample: <Empty density="inline" title="暂无运行记录" icon={<Inbox />} />,
              },
            ]}
          />
        }
        scenario={<EmptyScenario key={revision} />}
        specification="持续状态用 Alert，短暂结果用 Toast，可撤销操作在通知中提供撤销。Skeleton 使用与内容相同的形状，EmptyState 根据首次为空或筛选无结果切换密度。"
        code={`<Toaster />
toast.success('已归档任务', {
  action: { label: '撤销', onClick: restoreTask },
})

<EmptyState kind="no-results" title="没有匹配的任务" action={clearFilters} />`}
      />
    </>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <FeedbackWorkbench /> };
