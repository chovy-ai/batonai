import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  EmptyState,
  Resizable,
  ResizableHandle,
  ResizablePanel,
  ScrollArea,
  Tooltip,
} from '@batonai/ui/components';
import { ChevronRight } from '@batonai/ui/icons';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { PanelImperativeHandle } from 'react-resizable-panels';
import { DesktopRunDetail } from './desktop-run-detail';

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
const compactBreakpoint = 768;
const initialListWidth = 38;
const minListWidth = 26;
const maxListWidth = 65;
type Run = (typeof runs)[number];

export function DesktopLayoutScenario() {
  const listId = useId();
  const headingId = useId();
  const frame = useRef<HTMLDivElement>(null);
  const listPane = useRef<PanelImperativeHandle>(null);
  const expandedWidth = useRef(initialListWidth);
  const listScroll = useRef(0);
  const selectedRunButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef(false);
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState<Run>();
  const [showDetail, setShowDetail] = useState(false);
  const [listWidth, setListWidth] = useState(initialListWidth);
  const collapsed = listWidth === 0;

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) {
      return;
    }
    const measure = () => setCompact(element.clientWidth < compactBreakpoint);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (pendingFocus.current) {
      pendingFocus.current = false;
      (showDetail ? backButton.current : selectedRunButton.current)?.focus({ preventScroll: true });
    }
  }, [showDetail]);

  const restoreListScroll = usePersistCallback((viewport: HTMLDivElement | null) => {
    if (viewport) {
      viewport.scrollTop = listScroll.current;
    }
  });

  const list = (
    <ScrollArea
      label="运行列表"
      viewportRef={restoreListScroll}
      onScroll={(event) => {
        listScroll.current = event.currentTarget.scrollTop;
      }}
    >
      <div className="min-w-0 p-2.5">
        <h3 id={headingId} tabIndex={-1} className="mb-2 text-label font-medium">
          全部运行
        </h3>
        <ul className="grid gap-1">
          {runs.map((run) => (
            <li key={run.name} className="grid min-w-0">
              <Tooltip content={run.name}>
                <Button
                  ref={selected === run ? selectedRunButton : undefined}
                  size="sm"
                  variant={selected === run ? 'selected' : 'ghost'}
                  aria-pressed={selected === run}
                  onClick={() => {
                    setSelected(run);
                    pendingFocus.current = compact;
                    setShowDetail(true);
                  }}
                >
                  <span className="min-w-0 flex-1 truncate text-start">{run.name}</span>
                  {compact && <ChevronRight aria-hidden="true" className="text-muted-foreground" />}
                </Button>
              </Tooltip>
            </li>
          ))}
        </ul>
      </div>
    </ScrollArea>
  );

  const detail = selected ? (
    <DesktopRunDetail
      run={selected}
      backButton={backButton}
      listHref={compact || collapsed ? undefined : `#${headingId}`}
      onBack={
        compact
          ? () => {
              pendingFocus.current = true;
              setShowDetail(false);
            }
          : undefined
      }
    />
  ) : (
    <div className="grid size-full place-items-center">
      <EmptyState title="选择一项运行" description="查看构建分支、耗时和执行记录。" />
    </div>
  );

  return (
    <div className="grid min-w-0 gap-2">
      {!compact && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button
            variant="outline"
            size="sm"
            aria-expanded={!collapsed}
            aria-controls={`${listId}-content`}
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
      )}
      <div
        ref={frame}
        className="h-64 min-w-0 overflow-hidden rounded-md border border-border bg-card"
      >
        {compact ? (
          showDetail ? (
            detail
          ) : (
            list
          )
        ) : (
          <Resizable
            orientation="horizontal"
            onLayoutChanged={(layout) => {
              const width = layout[listId];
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
              id={listId}
              panelRef={listPane}
              collapsible
              defaultSize={`${listWidth}%`}
              minSize={`${minListWidth}%`}
              maxSize={`${maxListWidth}%`}
            >
              <div id={`${listId}-content`} hidden={collapsed} className="h-full">
                {list}
              </div>
            </ResizablePanel>
            <ResizableHandle label="调整运行列表宽度" />
            <ResizablePanel>{detail}</ResizablePanel>
          </Resizable>
        )}
      </div>
    </div>
  );
}
