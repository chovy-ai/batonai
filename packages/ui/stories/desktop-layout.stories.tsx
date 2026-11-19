import {
  Badge,
  Breadcrumb,
  Button,
  Collapsible,
  Field,
  Resizable,
  ResizableHandle,
  ResizablePanel,
  ScrollArea,
  Select,
  Separator,
  Sheet,
  Switch,
} from '@batonai/ui/components';
import { PanelRightOpen } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ComponentWorkbench, WorkbenchMatrix } from './component-workbench';

const meta = { title: 'Components/Desktop Layout', tags: ['catalog'] } satisfies Meta;
export default meta;

const sides = [
  { value: 'right', label: '右侧' },
  { value: 'left', label: '左侧' },
];
const steps = Array.from({ length: 14 }, (_, index) => `步骤 ${index + 1} · 检查工作区配置`);
const breadcrumb = [
  { href: '#layout-tasks', label: '任务' },
  { href: '#layout-run', label: '运行' },
];

function RunPane() {
  return (
    <div className="grid gap-3">
      <Breadcrumb items={breadcrumb} current="检查构建" />
      <Separator />
      <Collapsible title="检查依赖" summary={<Badge variant="success">已完成</Badge>}>
        <p>核对工作区的 8 个包，依赖版本一致。</p>
      </Collapsible>
      <Collapsible title="查看构建日志" summary={<Badge variant="secondary">待处理</Badge>}>
        <div className="h-36">
          <ScrollArea label="构建日志" behavior="always">
            <ul className="grid gap-2 pr-4 text-caption text-muted-foreground">
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </ScrollArea>
        </div>
      </Collapsible>
    </div>
  );
}

function SplitScenario() {
  return (
    <div className="h-72 overflow-hidden rounded-lg border border-border bg-card">
      <Resizable orientation="horizontal">
        <ResizablePanel id="run-list" defaultSize="36%" minSize="24%" maxSize="70%">
          <ScrollArea label="运行列表" behavior="always">
            <div id="layout-tasks" className="min-w-0 p-3">
              <h2 className="mb-2 text-label font-semibold">全部运行</h2>
              <ul className="grid gap-1">
                {steps.map((step) => (
                  <li
                    key={step}
                    className="break-words border-b border-border py-1 text-caption text-muted-foreground"
                  >
                    {step}
                  </li>
                ))}
              </ul>
            </div>
          </ScrollArea>
        </ResizablePanel>
        <ResizableHandle label="调整运行列表宽度" />
        <ResizablePanel id="run-detail" minSize="30%">
          <ScrollArea label="运行详情">
            <div id="layout-run" className="min-w-0 p-3">
              <RunPane />
            </div>
          </ScrollArea>
        </ResizablePanel>
      </Resizable>
    </div>
  );
}

function DesktopLayoutWorkbench() {
  const [side, setSide] = useState<'left' | 'right'>('right');
  const [open, setOpen] = useState(false);
  const [vertical, setVertical] = useState(false);
  const [revision, setRevision] = useState(0);
  const reset = () => {
    setSide('right');
    setOpen(false);
    setVertical(false);
    setRevision((value) => value + 1);
  };

  return (
    <ComponentWorkbench
      title="桌面布局"
      description="打开侧边视图，展开运行区块，并通过鼠标或键盘调整分栏宽度。"
      source="Sheet · Resizable · ScrollArea · Collapsible · Breadcrumb · Separator"
      status={`${side === 'right' ? '右侧' : '左侧'}面板 · ${open ? '已打开' : '已收起'}`}
      onReset={reset}
      preview={
        <Sheet
          side={side}
          open={open}
          onOpenChange={setOpen}
          title="运行详情"
          description="检查构建结果与处理步骤。"
          trigger={
            <Button variant="outline">
              <PanelRightOpen aria-hidden="true" />
              打开侧边面板
            </Button>
          }
        >
          <RunPane />
        </Sheet>
      }
      inspector={
        <>
          <Field label="面板位置">
            {(control) => (
              <Select
                {...control}
                options={sides}
                value={side}
                onValueChange={(value) => setSide(value === 'left' ? 'left' : 'right')}
              />
            )}
          </Field>
          <Field label="上下分栏对照" layout="inline">
            {(control) => <Switch {...control} checked={vertical} onCheckedChange={setVertical} />}
          </Field>
        </>
      }
      matrix={
        <WorkbenchMatrix
          examples={[
            { label: '面包屑', sample: <Breadcrumb items={breadcrumb} current="构建详情" /> },
            {
              label: '可展开步骤',
              sample: (
                <Collapsible title="准备环境">
                  <p>Node.js 和工作区依赖已就绪。</p>
                </Collapsible>
              ),
            },
            {
              label: vertical ? '上下分栏' : '左右分栏',
              sample: (
                <div className="h-24 overflow-hidden rounded-md border border-border">
                  <Resizable
                    key={vertical ? 'vertical' : 'horizontal'}
                    orientation={vertical ? 'vertical' : 'horizontal'}
                  >
                    <ResizablePanel defaultSize="50%" minSize="25%">
                      <p className="p-2 text-caption">列表</p>
                    </ResizablePanel>
                    <ResizableHandle label="调整示例分栏" />
                    <ResizablePanel minSize="25%">
                      <p className="p-2 text-caption">详情</p>
                    </ResizablePanel>
                  </Resizable>
                </div>
              ),
            },
          ]}
        />
      }
      scenario={<SplitScenario key={revision} />}
      specification="Sheet 复用 Dialog 的焦点管理。ResizableHandle 支持拖拽和方向键，分栏尺寸按调用方提供的上下限约束。ScrollArea 中的内容可获得键盘焦点并独立滚动。"
      code={`<Resizable orientation="horizontal">
  <ResizablePanel defaultSize="36%" minSize="24%">{list}</ResizablePanel>
  <ResizableHandle label="调整运行列表宽度" />
  <ResizablePanel minSize="30%">{detail}</ResizablePanel>
</Resizable>`}
    />
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <DesktopLayoutWorkbench /> };
