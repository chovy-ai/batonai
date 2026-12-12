import { Button, Spinner } from '@batonai/ui/components';
import { Check, ListFilter, RotateCcw } from '@batonai/ui/icons';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';

export function ButtonWorkbench({ children }: { children: ReactNode }) {
  const [submission, setSubmission] = useState<'idle' | 'pending' | 'success' | 'canceled'>('idle');
  const [filterActive, setFilterActive] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const logId = useId();
  const pending = submission === 'pending';
  const submitted = submission === 'success';

  useEffect(() => {
    if (pending) {
      const timer = window.setTimeout(() => setSubmission('success'), 650);
      return () => window.clearTimeout(timer);
    }
  }, [pending]);

  return (
    <CatalogPage
      title="按钮"
      actions={
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setSubmission('idle');
            setFilterActive(false);
            setShowLog(false);
          }}
        >
          <RotateCcw aria-hidden="true" />
          重置样例
        </Button>
      }
    >
      <CatalogPanel title="任务操作">
        <form
          aria-label="提交任务"
          className="catalog-panel-body max-w-2xl"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmission('pending');
          }}
          onReset={() => setSubmission(submitted ? 'idle' : 'canceled')}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 pb-2">
            <h3 className="text-body font-medium">发布检查</h3>
            <p role="status" className="text-caption text-muted-foreground">
              {submitted ? '任务已提交' : submission === 'canceled' ? '已取消提交' : ''}
            </p>
          </div>
          <ul className="divide-y divide-border border-y border-border text-label">
            <li className="px-1">
              <div className="flex min-h-8 items-center justify-between gap-3">
                <span>检查构建结果</span>
                <Button
                  variant="link"
                  size="inline"
                  aria-expanded={showLog}
                  aria-controls={logId}
                  onClick={() => setShowLog((visible) => !visible)}
                >
                  {showLog ? '收起日志' : '查看日志'}
                </Button>
              </div>
              <p id={logId} hidden={!showLog} className="pb-2 text-caption text-muted-foreground">
                macOS 与 Linux 的构建检查均已通过，发布前请核对产物。
              </p>
            </li>
            {!filterActive && (
              <li className="flex min-h-8 items-center justify-between gap-3 px-1">
                <span>更新发布记录</span>
                <span className="inline-flex items-center gap-1 text-caption text-muted-foreground">
                  <Check className="size-3" aria-hidden="true" />
                  已完成
                </span>
              </li>
            )}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button
              variant={filterActive ? 'selected' : 'ghost'}
              size="sm"
              aria-pressed={filterActive}
              onClick={() => setFilterActive((active) => !active)}
            >
              <ListFilter aria-hidden="true" />
              仅看未完成
            </Button>
            <div className="ml-auto flex items-center gap-1">
              <Button variant="ghost" size="sm" type="reset" disabled={pending}>
                {submitted ? '重新提交' : '取消'}
              </Button>
              <Button
                size="sm"
                type="submit"
                disabled={pending || submitted}
                aria-busy={pending || undefined}
              >
                {pending && <Spinner size="sm" />}
                {pending ? '提交中…' : '提交任务'}
              </Button>
            </div>
          </div>
        </form>
      </CatalogPanel>
      {children}
    </CatalogPage>
  );
}
