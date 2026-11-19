import { Button, Collapsible, Field, Input, Progress } from '@batonai/ui/components';
import { RotateCcw } from '@batonai/ui/icons';
import { type FormEvent, useState } from 'react';
import { type RunState, RunStatus, runStatuses } from './run-details-status';

interface Attempt {
  status: RunState;
  previewReady: boolean;
  note?: string;
}

const queued: Attempt = { status: 'queued', previewReady: false };
const buildOutput = '已生成 12 个静态文件和预览清单。';

function attemptDetail({ status, previewReady }: Attempt) {
  if (status === 'running' && previewReady) {
    return '发布到预览环境 · 已运行 45 秒';
  }
  if (status === 'stopped' && !previewReady) {
    return '尚无运行输出。';
  }
  return runStatuses[status].detail;
}

function RunOutcome({ status, note }: Attempt) {
  if (status === 'completed') {
    return (
      <>
        <p>预览环境已更新。</p>
        {note && <p className="mt-2 wrap-anywhere">发布备注 · {note}</p>}
      </>
    );
  }

  if (status === 'failed') {
    return <p>部署服务返回 403。请检查发布凭据的部署权限。</p>;
  }

  return null;
}

export function RunScenario() {
  const [[current, ...history], setAttempts] = useState<[Attempt, ...Attempt[]]>([queued]);
  const [draft, setDraft] = useState('');
  const { status, previewReady } = current;

  const update = (change: Partial<Attempt>) => {
    setAttempts(([attempt, ...past]) => [{ ...attempt, ...change }, ...past]);
  };
  const stop = () => update({ status: 'stopped' });
  const reset = () => {
    setDraft('');
    setAttempts([queued]);
  };
  const restart = () => {
    setDraft('');
    setAttempts((previous) => [queued, ...previous]);
  };
  const approve = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    update({ status: 'running', note: draft.trim() || undefined });
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-label font-semibold">{`运行 #${history.length + 1}`}</span>
          <RunStatus example={runStatuses[status]} />
        </div>
        <Button variant="ghost" size="sm" onClick={reset}>
          <RotateCcw aria-hidden="true" />
          重置样例
        </Button>
      </div>

      <p className="text-body text-muted-foreground">{attemptDetail(current)}</p>

      {status === 'running' && (
        <Progress label="发布进度" max={2} value={previewReady ? 1 : null} />
      )}
      {previewReady && (
        <Collapsible title="构建预览产物">
          <p>{buildOutput}</p>
        </Collapsible>
      )}

      {status === 'queued' && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => update({ status: 'running' })}>
            开始运行
          </Button>
          <Button size="sm" variant="outline" onClick={stop}>
            取消
          </Button>
        </div>
      )}
      {status === 'running' && (
        <div className="flex flex-wrap gap-2">
          {previewReady ? (
            <>
              <Button size="sm" onClick={() => update({ status: 'completed' })}>
                完成发布
              </Button>
              <Button size="sm" variant="outline" onClick={() => update({ status: 'failed' })}>
                模拟失败
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={() => update({ status: 'waiting', previewReady: true })}>
              准备完成
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={stop}>
            停止
          </Button>
        </div>
      )}
      {status === 'waiting' && (
        <form className="grid max-w-sm gap-3" onSubmit={approve}>
          <Field label="发布备注" optional>
            {(control) => (
              <Input
                {...control}
                size="sm"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm">
              {draft.trim() ? '补充并继续' : '确认发布'}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={stop}>
              停止
            </Button>
          </div>
        </form>
      )}
      {(status === 'completed' || status === 'failed') && (
        <Collapsible key={status} title={status === 'completed' ? '查看结果' : '查看详情'}>
          <RunOutcome {...current} />
        </Collapsible>
      )}
      {(status === 'completed' || status === 'failed' || status === 'stopped') && (
        <div>
          <Button size="sm" onClick={restart}>
            {status === 'failed' ? '重试' : '再次运行'}
          </Button>
        </div>
      )}

      {history.length > 0 && (
        <section aria-label="历史运行" className="grid gap-2 border-t border-border pt-3">
          <h3 className="text-label font-semibold">历史运行</h3>
          {history.toReversed().map((attempt, index) => (
            <Collapsible
              key={index + 1}
              title={`运行 #${index + 1}`}
              summary={<RunStatus example={runStatuses[attempt.status]} />}
            >
              <div className="grid gap-2">
                <p>{attemptDetail(attempt)}</p>
                {attempt.previewReady && <p>{buildOutput}</p>}
                <RunOutcome {...attempt} />
              </div>
            </Collapsible>
          ))}
        </section>
      )}
    </div>
  );
}
