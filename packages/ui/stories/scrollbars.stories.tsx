import { ScrollArea, Table, TableHead } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { ScrollbarUsage } from './scrollbar-usage';

const meta = {
  title: 'Components/Scrollbars',
  tags: ['catalog'],
} satisfies Meta;
export default meta;

const modes = [
  { mode: 'native', label: '原生滚动', source: 'baton-scrollbar' },
  { mode: 'scroll', label: '滚动时显示', source: 'scroll' },
  { mode: 'auto', label: '溢出时显示', source: 'auto' },
  { mode: 'always', label: '常显滑块', source: 'always' },
] as const;

const directions = [
  { direction: 'vertical', label: '纵向' },
  { direction: 'horizontal', label: '横向' },
  { direction: 'both', label: '双向' },
] as const;

const steps = [
  { name: '读取工作区', target: 'batonai' },
  { name: '校验依赖', target: 'pnpm-lock.yaml' },
  { name: '生成类型定义', target: 'packages/proto' },
  { name: '检查模块边界', target: 'packages/ui' },
  { name: '运行单元测试', target: '浏览器和桌面' },
  { name: '构建主进程', target: 'apps/desktop' },
  { name: '构建渲染进程', target: 'apps/desktop' },
  { name: '打包构建产物', target: 'desktop-macos-arm64.dmg' },
];

function BuildSteps({ short = false, wide = false }: { short?: boolean; wide?: boolean }) {
  return (
    <ol className={`divide-y divide-border/70 px-3 py-1 text-label ${wide ? 'min-w-176' : ''}`}>
      {(short ? steps.slice(0, 2) : steps).map(({ name, target }) => (
        <li key={name} className={wide ? 'grid grid-cols-[10rem_1fr_8rem] gap-3 py-2' : 'py-2'}>
          <span>{name}</span>
          {wide && (
            <>
              <span className="text-muted-foreground">{target}</span>
              <span className="text-muted-foreground">已完成</span>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

function VisibilityMatrix() {
  return (
    <div className="min-w-0 border-y border-border/70">
      <Table aria-label="滚动条显示模式">
        <thead className="border-b border-border/70">
          <tr>
            <TableHead>内容状态</TableHead>
            {modes.map(({ mode, label, source }) => (
              <TableHead key={mode}>
                <span className="block">{label}</span>
                <code className="font-normal">{source}</code>
              </TableHead>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {[
            { label: '内容未溢出', short: true },
            { label: '内容已溢出', short: false },
          ].map(({ label, short }) => (
            <tr key={label}>
              <TableHead scope="row">{label}</TableHead>
              {modes.map(({ mode, label: modeLabel }) => (
                <td key={mode} className="border-s border-border/70">
                  <div className="h-24 min-w-36">
                    {mode === 'native' ? (
                      <section
                        aria-label={`${modeLabel} · ${label}`}
                        tabIndex={short ? undefined : 0}
                        className="baton-scrollbar h-full overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                      >
                        <BuildSteps short={short} />
                      </section>
                    ) : (
                      <ScrollArea behavior={mode} label={`${modeLabel} · ${label}`}>
                        <BuildSteps short={short} />
                      </ScrollArea>
                    )}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

function ScrollbarsWorkbench() {
  return (
    <CatalogPage title="滚动条">
      <CatalogPanel title="滚动方向">
        <p className="text-caption text-muted-foreground">
          用滚轮滚动，或聚焦样例后按方向键。滑块出现后可拖动。
        </p>
        <div className="grid gap-3 @2xl:grid-cols-3">
          {directions.map(({ direction, label }) => (
            <article key={direction} className="grid min-w-0 max-w-lg gap-1.5">
              <h3 className="px-0.5 text-label font-medium">{label}</h3>
              <div className="h-32 overflow-hidden rounded-md border border-border bg-card text-card-foreground">
                <ScrollArea direction={direction} label={`${label}滚动样例`}>
                  <BuildSteps short={direction === 'horizontal'} wide={direction !== 'vertical'} />
                </ScrollArea>
              </div>
            </article>
          ))}
        </div>
      </CatalogPanel>

      <CatalogPanel title="显示模式">
        <p className="text-caption text-muted-foreground @2xl:hidden">
          横向滚动表头可查看全部模式，也可聚焦表格后按方向键。
        </p>
        <VisibilityMatrix />
      </CatalogPanel>
      <ScrollbarUsage />
    </CatalogPage>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <ScrollbarsWorkbench /> };
