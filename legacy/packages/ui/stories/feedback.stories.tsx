import { Banner, Button, Field, Input, Link, Toaster, toast } from '@batonai/ui/components';
import { RefreshCw, RotateCcw } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef, useState } from 'react';
import { getThemeMode, type ThemeMode } from '../.storybook/theme';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { FeedbackListExamples } from './feedback-list-examples';
import { FeedbackLoadingExamples } from './feedback-loading-examples';
import { FeedbackRunExample } from './feedback-run-example';
import { FeedbackStateMatrix } from './feedback-state-matrix';

const meta = { title: 'Components/Feedback', tags: ['catalog'] } satisfies Meta;
export default meta;

const relatedStories = [
  { id: 'components-forms--workbench', label: '字段校验' },
  { id: 'components-overlays--workbench', label: '提交失败与删除确认' },
  { id: 'components-run-details--workbench', label: '长任务进度' },
];

function ConnectionExample() {
  const [connection, setConnection] = useState<'offline' | 'connecting' | 'connected'>('offline');
  const retryTimer = useRef<number>(undefined);
  const retryButton = useRef<HTMLButtonElement>(null);
  const draft = useRef<HTMLInputElement>(null);
  useEffect(() => () => window.clearTimeout(retryTimer.current), []);

  const retry = () => {
    setConnection('connecting');
    retryTimer.current = window.setTimeout(() => {
      if (
        document.activeElement === document.body ||
        document.activeElement === retryButton.current
      ) {
        draft.current?.focus();
      }
      setConnection('connected');
    }, 1400);
  };
  const connecting = connection === 'connecting';
  const connected = connection === 'connected';

  return (
    <div className="overflow-hidden rounded-md border border-border bg-card">
      {!connected && (
        <Banner
          variant={connecting ? 'info' : 'destructive'}
          loading={connecting}
          announce={connecting ? 'none' : 'assertive'}
          title={connecting ? '正在重新连接…' : '本地服务已断开'}
          description={connecting ? undefined : '本地服务无响应。草稿仍可编辑。'}
          action={
            <Button
              ref={retryButton}
              variant="outline"
              size="xs"
              disabled={connecting}
              aria-busy={connecting || undefined}
              onClick={retry}
            >
              <RefreshCw aria-hidden="true" />
              重新连接
            </Button>
          }
        />
      )}
      <div className="grid gap-2 px-(--baton-page-padding-x) py-3">
        <p role="status" className="sr-only">
          {connected ? '本地服务已连接' : connecting ? '正在重新连接…' : ''}
        </p>
        <div className="max-w-sm">
          <Field label="任务草稿">
            {(control) => <Input {...control} ref={draft} defaultValue="检查构建结果" />}
          </Field>
        </div>
      </div>
    </div>
  );
}

function FeedbackWorkbench({ theme }: { theme: ThemeMode }) {
  const [revision, setRevision] = useState(0);
  const reset = () => {
    toast.dismiss();
    setRevision((value) => value + 1);
  };
  const standalone = window.parent === window;
  const globals = theme === 'system' ? '' : `&globals=theme:${theme}`;

  return (
    <>
      <Toaster />
      <CatalogPage
        title="状态与反馈"
        actions={
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw aria-hidden="true" />
            重置样例
          </Button>
        }
      >
        <div key={revision} className="grid min-w-0 gap-4">
          <CatalogPanel title="本地服务连接">
            <ConnectionExample />
          </CatalogPanel>
          <CatalogPanel title="运行状态">
            <FeedbackRunExample />
          </CatalogPanel>
          <CatalogPanel title="提示与通知">
            <FeedbackStateMatrix />
          </CatalogPanel>
          <CatalogPanel title="加载反馈">
            <FeedbackLoadingExamples />
          </CatalogPanel>
          <CatalogPanel title="空状态与待确认事项">
            <FeedbackListExamples />
          </CatalogPanel>
          <div className="flex flex-wrap gap-x-2">
            {relatedStories.map(({ id, label }) => (
              <Button key={id} asChild variant="link" size="sm">
                <Link
                  variant="unstyled"
                  href={
                    standalone
                      ? `./iframe.html?id=${id}&viewMode=story${globals}`
                      : `./?path=/story/${id}${globals}`
                  }
                  target={standalone ? undefined : '_top'}
                >
                  {label}
                </Link>
              </Button>
            ))}
          </div>
        </div>
      </CatalogPage>
    </>
  );
}

export const Workbench: StoryObj<typeof meta> = {
  render: (_args, { globals }) => <FeedbackWorkbench theme={getThemeMode(globals.theme)} />,
};
