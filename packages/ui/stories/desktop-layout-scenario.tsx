import {
  Badge,
  Breadcrumb,
  Button,
  Collapsible,
  Resizable,
  ResizableHandle,
  ResizablePanel,
  ScrollArea,
  Tooltip,
} from '@batonai/ui/components';
import { useRef, useState } from 'react';
import type { PanelImperativeHandle } from 'react-resizable-panels';

const runs = [
  { name: '桌面应用构建', branch: 'main', duration: '1 分 42 秒' },
  { name: '渲染进程检查', branch: 'codex/renderer', duration: '48 秒' },
  { name: '接口类型检查', branch: 'codex/proto', duration: '19 秒' },
  { name: '本地服务构建', branch: 'codex/daemon', duration: '37 秒' },
  { name: '模块边界检查', branch: 'main', duration: '12 秒' },
  { name: '桌面应用打包', branch: 'main', duration: '2 分 10 秒' },
  { name: '产物校验', branch: 'release', duration: '25 秒' },
  { name: '冒烟检查', branch: 'release', duration: '1 分 06 秒' },
] as const;
const listTrail = [{ href: '#layout-run-list-heading', label: '全部运行' }];
const initialListWidth = 38;
const minListWidth = 26;
const maxListWidth = 65;

export function DesktopLayoutScenario() {
  const listPane = useRef<PanelImperativeHandle>(null);
  const expandedWidth = useRef(initialListWidth);
  const [selected, setSelected] = useState<(typeof runs)[number]>(runs[0]);
  const [listWidth, setListWidth] = useState(initialListWidth);
  const collapsed = listWidth === 0;

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button
          variant="outline"
          size="sm"
          aria-expanded={!collapsed}
          aria-controls="layout-run-list-content"
          onClick={() => {
            if (collapsed) {
              listPane.current?.resize(`${expandedWidth.current}%`);
            } else {
              listPane.current?.collapse();
            }
          }}
        >
          {collapsed ? '展开运行列表' : '收起运行列表'}
        </Button>
        <output className="text-caption text-muted-foreground tabular-nums">
          {collapsed
            ? ''
            : `宽度 ${Math.round(listWidth)}% · 范围 ${minListWidth}–${maxListWidth}%`}
        </output>
      </div>
      <div className="h-64 overflow-hidden rounded-md border border-border bg-card">
        <Resizable
          orientation="horizontal"
          onLayoutChanged={(layout) => {
            const width = layout['layout-run-list'];
            if (width === undefined) {
              return;
            }
            if (width > 0) {
              expandedWidth.current = width;
            }
            setListWidth(width);
          }}
        >
          <ResizablePanel
            id="layout-run-list"
            panelRef={listPane}
            collapsible
            defaultSize={`${initialListWidth}%`}
            minSize={`${minListWidth}%`}
            maxSize={`${maxListWidth}%`}
          >
            <div id="layout-run-list-content" hidden={collapsed} className="h-full">
              <ScrollArea label="运行列表">
                <div className="min-w-0 p-2.5">
                  <h3
                    id="layout-run-list-heading"
                    tabIndex={-1}
                    className="mb-2 text-label font-medium"
                  >
                    全部运行
                  </h3>
                  <ul className="grid gap-1">
                    {runs.map((run) => (
                      <li key={run.name} className="grid min-w-0">
                        <Tooltip content={run.name}>
                          <Button
                            size="sm"
                            variant={selected === run ? 'selected' : 'ghost'}
                            aria-pressed={selected === run}
                            onClick={() => setSelected(run)}
                          >
                            <span className="min-w-0 flex-1 truncate text-start">{run.name}</span>
                          </Button>
                        </Tooltip>
                      </li>
                    ))}
                  </ul>
                </div>
              </ScrollArea>
            </div>
          </ResizablePanel>
          <ResizableHandle label="调整运行列表宽度" />
          <ResizablePanel id="layout-run-detail">
            <ScrollArea label="运行详情">
              <div className="grid min-w-0 gap-3 p-3 pr-4">
                <Breadcrumb items={collapsed ? [] : listTrail} current={selected.name} />
                <dl className="grid gap-2 text-label">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                    <dt className="text-muted-foreground">分支</dt>
                    <dd className="min-w-0 break-all">{selected.branch}</dd>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <dt className="text-muted-foreground">耗时</dt>
                    <dd>{selected.duration}</dd>
                  </div>
                </dl>
                <Collapsible title="执行记录" summary={<Badge variant="success">成功</Badge>}>
                  <ol className="grid list-inside list-decimal gap-2 text-caption">
                    <li>读取工作区配置</li>
                    <li>检出 {selected.branch}</li>
                    <li>校验依赖</li>
                    <li>执行「{selected.name}」</li>
                    <li>写入运行结果</li>
                  </ol>
                </Collapsible>
              </div>
            </ScrollArea>
          </ResizablePanel>
        </Resizable>
      </div>
    </div>
  );
}
