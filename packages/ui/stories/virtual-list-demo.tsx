import {
  Button,
  Checkbox,
  SelectionBar,
  VirtualList,
  type VirtualListHandle,
} from '@batonai/ui/components';
import { useRef, useState } from 'react';

const totalRows = 5000;

export function VirtualListDemo() {
  const listRef = useRef<VirtualListHandle>(null);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set([1, 2]));

  const toggleRow = (index: number, checked: boolean) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) {
        next.add(index);
      } else {
        next.delete(index);
      }
      return next;
    });
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => listRef.current?.scrollToIndex(0)}>
          回到顶部
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => listRef.current?.scrollToIndex(2499, { align: 'center' })}
        >
          跳转到第 2,500 行
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => listRef.current?.scrollToIndex(totalRows - 1, { align: 'end' })}
        >
          跳转到底部
        </Button>
        <span className="text-caption text-muted-foreground tabular-nums">
          共 {totalRows.toLocaleString()} 行（仅渲染视口附近 DOM）
        </span>
      </div>

      <div className="relative h-72 overflow-hidden rounded-xl border border-border bg-card">
        <VirtualList
          ref={listRef}
          count={totalRows}
          label="长任务列表"
          renderItem={(index) => {
            const isSelected = selected.has(index);
            return (
              <div
                className={
                  isSelected
                    ? 'flex h-(--baton-row-height) items-center gap-3 border-b border-border bg-selection px-3 text-label hover:bg-selection-hover'
                    : 'flex h-(--baton-row-height) items-center gap-3 border-b border-border px-3 text-label hover:bg-muted'
                }
              >
                <Checkbox
                  aria-label={`选择任务 ${index + 1}`}
                  checked={isSelected}
                  onCheckedChange={(checked) => toggleRow(index, checked === true)}
                />
                <span className="shrink-0 font-mono text-caption text-muted-foreground tabular-nums">
                  {String(index + 1).padStart(4, '0')}
                </span>
                <span className="min-w-0 flex-1 truncate">校验构建产物与依赖边界</span>
                <span className="shrink-0 text-caption text-muted-foreground">
                  {index % 2 === 0 ? '林晓' : '陈扬'}
                </span>
              </div>
            );
          }}
        />
        <SelectionBar
          position="overlay"
          count={selected.size}
          summary={`已选 ${selected.size} 个任务`}
          onClear={() => setSelected(new Set())}
          actions={
            <Button size="sm" onClick={() => setSelected(new Set())}>
              批量归档
            </Button>
          }
        />
      </div>
    </div>
  );
}
