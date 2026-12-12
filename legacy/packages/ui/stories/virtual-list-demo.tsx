import {
  Button,
  Checkbox,
  SelectionBar,
  VirtualList,
  type VirtualListHandle,
} from '@batonai/ui/components';
import { useMemo, useRef, useState } from 'react';

const sampleRows = Array.from({ length: 5000 }, (_, index) => index + 1);

export function VirtualListDemo() {
  const listRef = useRef<VirtualListHandle>(null);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [archived, setArchived] = useState<ReadonlySet<number>>(new Set());
  const [batchResult, setBatchResult] = useState('');
  const rows = useMemo(() => sampleRows.filter((id) => !archived.has(id)), [archived]);

  const toggleRow = (id: number, checked: boolean) => {
    if (checked) {
      setBatchResult('');
    }
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  return (
    <section
      aria-label="长任务列表预览"
      className="grid gap-3"
      onKeyDown={(event) => {
        if (
          event.key === 'Escape' &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing &&
          selected.size > 0
        ) {
          event.preventDefault();
          setSelected(new Set());
        }
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={rows.length === 0}
          onClick={() => listRef.current?.scrollToIndex(0)}
        >
          回到顶部
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={rows.length < 2500}
          onClick={() => listRef.current?.scrollToIndex(2499, { align: 'center' })}
        >
          跳转到第 2,500 行
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={rows.length === 0}
          onClick={() => listRef.current?.scrollToIndex(rows.length - 1, { align: 'end' })}
        >
          跳转到底部
        </Button>
        <span className="text-caption text-muted-foreground tabular-nums">
          共 {rows.length.toLocaleString()} 行
        </span>
      </div>

      <div className="relative h-72 overflow-hidden border-y border-border">
        <VirtualList
          ref={listRef}
          count={rows.length}
          getItemKey={(index) => rows[index] ?? index}
          label="长任务列表"
          renderItem={(index) => {
            const id = rows[index];
            if (id === undefined) {
              return null;
            }
            const isSelected = selected.has(id);
            return (
              <div
                data-selected={isSelected || undefined}
                className="group flex h-(--baton-row-height) items-center gap-3 px-3 text-body hover:bg-muted data-selected:bg-selection data-selected:hover:bg-selection-hover"
              >
                <div className="flex pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-data-selected:opacity-100">
                  <Checkbox
                    aria-label={`选择任务 ${id}`}
                    checked={isSelected}
                    onCheckedChange={(checked) => toggleRow(id, checked === true)}
                  />
                </div>
                <span className="shrink-0 font-mono text-caption text-muted-foreground tabular-nums">
                  {String(id).padStart(4, '0')}
                </span>
                <span className="min-w-0 flex-1 truncate">校验构建产物与依赖边界</span>
                <span className="shrink-0 text-caption text-muted-foreground">
                  {id % 2 === 1 ? '林晓' : '陈扬'}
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
            <Button
              size="sm"
              onClick={() => {
                setArchived((previous) => new Set([...previous, ...selected]));
                setBatchResult(`已归档 ${selected.size} 个任务`);
                setSelected(new Set());
              }}
            >
              批量归档
            </Button>
          }
        />
      </div>
      <p role="status" className={batchResult ? 'text-caption text-muted-foreground' : 'sr-only'}>
        {batchResult}
      </p>
    </section>
  );
}
