import { Button, Link, ScrollArea, Sheet, Spinner } from '@batonai/ui/components';
import { PanelLeftOpen, PanelRightOpen } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ComponentWorkbench } from './component-workbench';
import { artifacts } from './desktop-layout-data';
import { DesktopLayoutMatrix } from './desktop-layout-matrix';
import { DesktopLayoutPreview } from './desktop-layout-preview';

const meta = { title: 'Components/Desktop Layout', tags: ['catalog'] } satisfies Meta;
export default meta;

const logSteps = [
  '读取构建配置',
  '校验依赖版本',
  '安装工作区依赖',
  '生成接口类型',
  '检查模块依赖',
  '运行类型检查',
  '执行单元测试',
  '构建主进程',
  '构建渲染进程',
  '打包桌面应用',
  '校验安装包',
  '写入构建产物',
];

function RunLogSheet() {
  const [open, setOpen] = useState(false);
  const [diagnostics, setDiagnostics] = useState<'idle' | 'generating' | 'ready'>('idle');
  const busy = diagnostics === 'generating';

  const generateDiagnostics = async () => {
    setDiagnostics('generating');
    await new Promise((resolve) => window.setTimeout(resolve, 1800));
    setDiagnostics('ready');
  };

  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      busy={busy}
      title="运行日志"
      initialFocus="dialog"
      padding="none"
      trigger={
        <Button variant="outline">
          <PanelRightOpen aria-hidden="true" />
          查看运行日志
        </Button>
      }
      footer={
        <>
          {diagnostics === 'ready' && <p role="status">诊断已生成</p>}
          <Button
            size="sm"
            disabled={busy}
            aria-busy={busy || undefined}
            onClick={generateDiagnostics}
          >
            {busy ? (
              <>
                <Spinner />
                生成中…
              </>
            ) : (
              '生成诊断'
            )}
          </Button>
        </>
      }
    >
      <ScrollArea label="日志条目">
        <ol className="divide-y divide-border px-5 py-2">
          {logSteps.map((step, index) => (
            <li key={step} className="flex items-baseline gap-3 py-2.5 text-label">
              <time className="shrink-0 text-caption text-muted-foreground tabular-nums">
                10:02:{String(index * 4).padStart(2, '0')}
              </time>
              {step}
            </li>
          ))}
        </ol>
      </ScrollArea>
    </Sheet>
  );
}

function DesktopLayoutWorkbench() {
  const [revision, setRevision] = useState(0);

  return (
    <ComponentWorkbench
      title="桌面布局"
      onReset={() => setRevision((value) => value + 1)}
      preview={<DesktopLayoutPreview key={revision} />}
      matrix={<DesktopLayoutMatrix key={revision} />}
      scenario={
        <div key={revision} className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="./iframe.html?id=components-local-conversation--workspace&viewMode=story">
              打开桌面工作区
            </Link>
          </Button>
          <Sheet
            side="left"
            title="构建产物"
            initialFocus="dialog"
            trigger={
              <Button variant="outline">
                <PanelLeftOpen aria-hidden="true" />
                查看构建产物
              </Button>
            }
          >
            <ul className="divide-y divide-border">
              {artifacts.map((artifact) => (
                <li key={artifact} className="py-2 text-label">
                  {artifact}
                </li>
              ))}
            </ul>
          </Sheet>
          <RunLogSheet />
        </div>
      }
    />
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <DesktopLayoutWorkbench /> };
