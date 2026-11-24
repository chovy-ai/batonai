import { Button, Collapsible, Field, Input, Progress, RunStatus } from '@batonai/ui/components';
import { RotateCcw } from '@batonai/ui/icons';
import { type FormEvent, useLayoutEffect, useRef, useState } from 'react';
import { RunDetailsOutput } from './run-details-output';
import type { Attempt } from './run-details-status';
import { RunDetailsSummary } from './run-details-summary';

const queued: Attempt = { status: 'queued' };

export function RunScenario() {
  const [[current, ...history], setAttempts] = useState<[Attempt, ...Attempt[]]>([queued]);
  const [draft, setDraft] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);
  const { status, stage } = current;
  const attemptNumber = history.length + 1;
  const publishing = stage === 'publish';

  useLayoutEffect(() => {
    if (focusHeading.current) {
      focusHeading.current = false;
      heading.current?.focus();
    }
  });

  const update = (change: Partial<Attempt>) => {
    focusHeading.current = true;
    setAttempts(([attempt, ...past]) => [{ ...attempt, ...change }, ...past]);
  };
  const stop = () => update({ status: 'interrupted' });
  const reset = () => {
    setDraft('');
    setAttempts([queued]);
  };
  const restart = () => {
    focusHeading.current = true;
    setDraft('');
    setAttempts((previous) => [queued, ...previous]);
  };
  const approve = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    update({ status: 'running', stage: 'publish', note: draft.trim() || undefined });
  };

  return (
    <div className="grid min-w-0 content-start gap-3">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3
              ref={heading}
              tabIndex={-1}
              className="rounded-sm text-body font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {`第 ${attemptNumber} 次运行`}
            </h3>
            <div role="status">
              <RunStatus status={status} />
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw aria-hidden="true" />
            重置样例
          </Button>
        </div>
        <div aria-live="polite">
          <RunDetailsSummary attempt={current} />
        </div>
      </div>
      {status === 'running' && <Progress label="发布进度" max={2} value={publishing ? 1 : null} />}

      {status === 'queued' && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => update({ status: 'running', stage: 'build' })}>
            开始运行
          </Button>
          <Button size="sm" variant="outline" onClick={stop}>
            取消
          </Button>
        </div>
      )}
      {status === 'running' && (
        <div className="flex flex-wrap gap-2">
          {publishing ? (
            <>
              <Button
                size="sm"
                onClick={() =>
                  update({ status: 'completed', completedAt: new Date().toISOString() })
                }
              >
                完成发布
              </Button>
              <Button size="sm" variant="outline" onClick={() => update({ status: 'failed' })}>
                模拟失败
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={() => update({ status: 'pending', stage: 'review' })}>
              准备完成
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={stop}>
            停止
          </Button>
        </div>
      )}
      {status === 'pending' && (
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
      <RunDetailsOutput key={attemptNumber} attempt={current} />

      {(status === 'completed' || status === 'failed' || status === 'interrupted') && (
        <div>
          <Button size="sm" onClick={restart}>
            {status === 'failed' ? '重试' : '再次运行'}
          </Button>
        </div>
      )}

      {history.length > 0 && (
        <section aria-label="历史运行" className="mt-1 grid gap-1 border-t border-border pt-3">
          <h3 className="text-body font-medium">历史运行</h3>
          {history.toReversed().map((attempt, index) => (
            <Collapsible
              key={index + 1}
              title={`第 ${index + 1} 次运行`}
              summary={<RunStatus status={attempt.status} />}
              appearance="plain"
            >
              <div className="grid gap-2 ps-7 pb-2">
                <RunDetailsSummary attempt={attempt} />
                <RunDetailsOutput attempt={attempt} />
              </div>
            </Collapsible>
          ))}
        </section>
      )}
    </div>
  );
}
