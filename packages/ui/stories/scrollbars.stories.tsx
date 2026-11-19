import { ScrollArea } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ComponentPreview } from './component-preview';
import { ComponentPreviewPanel } from './component-preview-panel';
import { ScrollbarUsage } from './scrollbar-usage';

const meta = { title: 'Components/Scrollbars', tags: ['catalog'] } satisfies Meta;
export default meta;

const modes = [
  { mode: 'native', label: '系统默认', source: '原生滚动 · 按需显示' },
  { mode: 'scroll', label: '滚动时显示', source: 'ScrollArea · scroll' },
  { mode: 'auto', label: '溢出时显示', source: 'ScrollArea · auto' },
  { mode: 'always', label: '常驻轨道', source: 'ScrollArea · always' },
] as const;

const sizes = [
  { label: '内容未溢出', count: 2 },
  { label: '内容已溢出', count: 8 },
];

const tracks = [
  {
    track: 'transparent',
    label: '透明轨道',
    hint: '适合侧栏、宽表格和浮层选项，让列表内容保持视觉优先。',
  },
  {
    track: 'muted',
    label: '有底色轨道',
    hint: '适合需要频繁拖动滑块的固定日志窗或双向分栏，用底色标出可拖拽范围。',
  },
] as const;

const directions = [
  { direction: 'vertical', label: '纵向', hint: '列表和日志超过面板高度。', count: 8 },
  { direction: 'horizontal', label: '横向', hint: '宽表格和长代码行超出容器。', count: 2 },
  { direction: 'both', label: '双向', hint: '内容同时超出容器的宽度和高度。', count: 8 },
] as const;

const steps = [
  '读取工作区',
  '校验依赖',
  '生成类型定义',
  '检查模块边界',
  '运行单元测试',
  '构建主进程',
  '构建渲染进程',
  '打包构建产物',
];

function BuildSteps({ count, wide = false }: { count: number; wide?: boolean }) {
  return (
    <ol className={`divide-y divide-border px-3 py-1 text-label ${wide ? 'min-w-104' : ''}`}>
      {steps.slice(0, count).map((step) => (
        <li key={step} className="flex items-center justify-between gap-3 py-2">
          {step}
          {wide && <span className="text-caption text-muted-foreground">构建流程 · 已完成</span>}
        </li>
      ))}
    </ol>
  );
}

function VisibilityMatrix() {
  return (
    <div className="component-preview-table-wrap baton-scrollbar">
      <table className="component-preview-table" aria-label="滚动条显示模式">
        <thead>
          <tr>
            <th scope="col">内容状态</th>
            {modes.map(({ mode, label, source }) => (
              <th key={mode} scope="col" className="min-w-32">
                <span className="block">{label}</span>
                <span className="font-normal">{source}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sizes.map(({ label, count }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {modes.map(({ mode, label: modeLabel }) => (
                <td key={mode}>
                  <div className="h-24 min-w-0 overflow-hidden rounded-md border border-border">
                    {mode === 'native' ? (
                      <section
                        aria-label={`${modeLabel} · ${label}`}
                        className="baton-scrollbar h-full overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                      >
                        <BuildSteps count={count} />
                      </section>
                    ) : (
                      <ScrollArea behavior={mode} label={`${modeLabel} · ${label}`}>
                        <BuildSteps count={count} />
                      </ScrollArea>
                    )}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ScrollbarsWorkbench() {
  return (
    <ComponentPreview title="滚动条" component="ScrollArea">
      <ComponentPreviewPanel title="状态预览" label="滚动条状态">
        <p className="px-4 pt-3 pb-2 text-caption text-muted-foreground">
          默认静止时隐藏，滚动时显示半透明滑块。可以用滚轮，也可以聚焦样例后按方向键。
        </p>
        <VisibilityMatrix />
      </ComponentPreviewPanel>

      <section className="component-preview-group" aria-labelledby="scrollbar-tracks-heading">
        <h2 id="scrollbar-tracks-heading">轨道样式</h2>
        <p className="text-caption text-muted-foreground">
          下面两个样例持续显示滑块，便于对照轨道。
        </p>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {tracks.map(({ track, label, hint }) => (
            <article key={track} className="component-preview-frame component-preview-sample">
              <h3>{label}</h3>
              <p className="text-caption text-muted-foreground">{hint}</p>
              <div className="h-32 overflow-hidden rounded-md border border-border">
                <ScrollArea behavior="auto" track={track} label={`${label}滚动样例`}>
                  <BuildSteps count={8} />
                </ScrollArea>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="component-preview-group" aria-labelledby="scrollbar-directions-heading">
        <h2 id="scrollbar-directions-heading">滚动方向</h2>
        <div className="component-preview-context">
          {directions.map(({ direction, label, hint, count }) => (
            <article key={direction} className="component-preview-frame component-preview-sample">
              <h3>{label}</h3>
              <p className="text-caption text-muted-foreground">{hint}</p>
              <div className="h-32 max-w-80 overflow-hidden rounded-md border border-border">
                <ScrollArea direction={direction} label={`${label}滚动样例`}>
                  <BuildSteps count={count} wide={direction !== 'vertical'} />
                </ScrollArea>
              </div>
            </article>
          ))}
        </div>
      </section>

      <ScrollbarUsage />
    </ComponentPreview>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <ScrollbarsWorkbench /> };
