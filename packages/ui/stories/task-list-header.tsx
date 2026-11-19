import {
  Button,
  Checkbox,
  Field,
  Input,
  PageHeader,
  Popover,
  Tooltip,
} from '@batonai/ui/components';
import { ListChecks, Plus, Search, Settings } from '@batonai/ui/icons';
import type { ComponentProps } from 'react';
import { CreateTask } from './create-task-demo';

function TaskCreationTrigger(props: ComponentProps<typeof Button>) {
  return (
    <Tooltip content="创建任务">
      <Button {...props} variant="ghost" size="icon-sm" aria-label="创建任务">
        <Plus aria-hidden="true" />
      </Button>
    </Tooltip>
  );
}

export function TaskListHeader({
  showControls,
  query,
  onQueryChange,
  showAssignee,
  onShowAssigneeChange,
  onCreated,
}: {
  showControls: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  showAssignee: boolean;
  onShowAssigneeChange: (show: boolean) => void;
  onCreated: (title: string) => void;
}) {
  const search = (
    <Input
      aria-label="搜索任务"
      placeholder="输入任务标题…"
      value={query}
      onChange={(event) => onQueryChange(event.currentTarget.value)}
    />
  );

  return (
    <PageHeader
      title="任务"
      icon={<ListChecks />}
      filters={showControls ? search : undefined}
      actions={
        showControls && (
          <>
            <div className="hidden @max-[36rem]:block">
              <Popover
                align="end"
                label="搜索任务"
                trigger={
                  <Tooltip content="搜索任务">
                    <Button
                      size="icon-sm"
                      variant={query.trim() ? 'selected' : 'ghost'}
                      aria-label="搜索任务"
                    >
                      <Search aria-hidden="true" />
                    </Button>
                  </Tooltip>
                }
              >
                {search}
              </Popover>
            </div>
            <Popover
              align="end"
              label="显示设置"
              trigger={
                <Tooltip content="显示设置">
                  <Button size="icon-sm" variant="ghost" aria-label="显示设置">
                    <Settings aria-hidden="true" />
                  </Button>
                </Tooltip>
              }
            >
              <Field label="显示负责人" layout="inline">
                {(control) => (
                  <Checkbox
                    {...control}
                    checked={showAssignee}
                    onCheckedChange={(checked) => onShowAssigneeChange(checked === true)}
                  />
                )}
              </Field>
            </Popover>
            <CreateTask trigger={<TaskCreationTrigger />} onCreated={onCreated} />
          </>
        )
      }
    />
  );
}
