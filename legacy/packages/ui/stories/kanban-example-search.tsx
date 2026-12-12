import { Button, Popover, SearchInput } from '@batonai/ui/components';
import { Search } from '@batonai/ui/icons';
import { memo } from 'react';

interface KanbanExampleSearchProps {
  compact?: boolean;
  controlId: string;
  value: string;
  onChange: (value: string) => void;
}

export const KanbanExampleSearch = memo(function KanbanExampleSearch({
  compact = false,
  controlId,
  value,
  onChange,
}: KanbanExampleSearchProps) {
  const input = (
    <SearchInput
      id={compact ? undefined : controlId}
      aria-label="搜索任务"
      placeholder="输入任务标题或编号…"
      value={value}
      onValueChange={onChange}
    />
  );

  return compact ? (
    <div className="hidden @max-[36rem]:block">
      <Popover
        label="搜索任务"
        align="end"
        showTriggerTooltip
        trigger={
          <Button
            id={controlId}
            size="icon-sm"
            variant={value.trim() ? 'selected' : 'ghost'}
            aria-label={value.trim() ? '搜索任务（已筛选）' : '搜索任务'}
          >
            <Search aria-hidden="true" />
          </Button>
        }
      >
        <div className="w-60 max-w-full">{input}</div>
      </Popover>
    </div>
  ) : (
    <div className="mr-auto w-full max-w-80">{input}</div>
  );
});
