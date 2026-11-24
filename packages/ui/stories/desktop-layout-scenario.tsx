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
import {
  compactBreakpoint,
  type DesktopRun,
  initialListWidth,
  maxListWidth,
  minListWidth,
  runs,
} from './desktop-layout-data';
import { DesktopRunDetail } from './desktop-run-detail';

export function DesktopLayoutScenario() {
  const listId = useId();
  const headingId = useId();
  const frame = useRef<HTMLDivElement>(null);
  const listPane = useRef<PanelImperativeHandle>(null);
  const expandedWidth = useRef(initialListWidth);
  const listScroll = useRef(0);
  const pendingFocus = useRef<number>(undefined);
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState<DesktopRun>();
  const [showDetail, setShowDetail] = useState(false);
  const [listWidth, setListWidth] = useState(initialListWidth);
  const collapsed = listWidth === 0;

  const measure = usePersistCallback(() => {
    const element = frame.current;
    const next = (element?.clientWidth ?? 0) < compactBreakpoint;
    if (!element?.clientWidth || next === compact) {
      return;
    }
    const focused = element.ownerDocument.activeElement;
    if (focused instanceof HTMLElement && element.contains(focused)) {
      const inDetail = Boolean(focused.closest('[data-run-detail]'));
      pendingFocus.current = Number(focused.dataset.runIndex ?? runs.indexOf(selected ?? runs[0]));
      if (next) {
        setShowDetail(inDetail && Boolean(selected));
      }
    }
    setCompact(next);
  });

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) {
      return;
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const index = pendingFocus.current;
    if (index !== undefined) {
      pendingFocus.current = undefined;
      const selector =
        compact && showDetail
          ? '[data-run-back]'
          : !compact && collapsed
            ? '[data-run-pane-toggle]'
            : `[data-run-index="${index}"]`;
      frame.current?.querySelector<HTMLButtonElement>(selector)?.focus({ preventScroll: true });
    }
  }, [compact, showDetail, collapsed]);

  const restoreListScroll = usePersistCallback((viewport: HTMLDivElement | null) => {
    if (viewport) {
      viewport.scrollTop = listScroll.current;
    }
  });

  const list = (
    <div className="flex h-full min-w-0 flex-col bg-sidebar">
      <h3 id={headingId} tabIndex={-1} className="px-4 pt-3 pb-2 text-label font-medium">
        全部运行
      </h3>
      <ScrollArea
        label="运行列表"
        viewportRef={restoreListScroll}
        onScroll={(event) => {
          listScroll.current = event.currentTarget.scrollTop;
        }}
      >
        <ul className="grid gap-1 px-2 pb-2">
          {runs.map((run, index) => (
            <li key={run.name} className="grid min-w-0">
              <Tooltip content={run.name}>
                <Button
                  data-run-index={index}
                  variant={selected === run ? 'selected' : 'ghost'}
                  aria-pressed={selected === run}
                  onClick={() => {
                    setSelected(run);
                    pendingFocus.current = compact ? index : undefined;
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
      </ScrollArea>
    </div>
  );

  const detail = selected ? (
    <DesktopRunDetail
      run={selected}
      listHref={compact || collapsed ? undefined : `#${headingId}`}
      onBack={
        compact
          ? () => {
              pendingFocus.current = runs.indexOf(selected);
              setShowDetail(false);
            }
          : undefined
      }
    />
  ) : (
    <div className="grid size-full place-items-center bg-card text-card-foreground">
      <EmptyState title="选择一项运行" description="查看构建分支、耗时和执行记录。" />
    </div>
  );
  const compactPane = showDetail ? detail : list;
  return (
    <div ref={frame} className="flex h-full min-w-0 flex-col">
      {!compact && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-background px-(--baton-page-padding-x) py-2">
          <Button
            variant="outline"
            size="sm"
            aria-expanded={!collapsed}
            aria-controls={`${listId}-content`}
            data-run-pane-toggle=""
            onClick={() =>
              collapsed
                ? listPane.current?.resize(`${expandedWidth.current}%`)
                : listPane.current?.collapse()
            }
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
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
        {compact ? (
          compactPane
        ) : (
          <Resizable
            orientation="horizontal"
            onLayoutChanged={(layout) => {
              const width = layout[listId];
              if (width !== undefined) {
                expandedWidth.current = width || expandedWidth.current;
                setListWidth(width);
              }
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
