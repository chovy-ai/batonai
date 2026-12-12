import { Badge, Collapsible, PropertyList, PropertyRow } from '@batonai/ui/components';
import { Link } from '@batonai/ui/icons';
import { memo } from 'react';
import type { ExampleTask } from './kanban-example-data';

export const KanbanExampleDetailRelated = memo(function KanbanExampleDetailRelated({
  task,
}: {
  task: ExampleTask;
}) {
  return (
    <>
      <Collapsible appearance="plain" title="唤醒">
        <p className="px-2 py-1 text-caption text-muted-foreground">暂无唤醒记录</p>
      </Collapsible>
      <Collapsible appearance="plain" title="Pull Request" defaultOpen={Boolean(task.pullRequest)}>
        <div className="px-2 py-1">
          {task.pullRequest ? (
            <Badge variant="outline">
              <Link size={12} aria-hidden="true" />
              {task.pullRequest}
            </Badge>
          ) : (
            <p className="text-caption text-muted-foreground">暂无关联的 Pull Request</p>
          )}
        </div>
      </Collapsible>
      <Collapsible appearance="plain" title="环境">
        <p className="px-2 py-1 text-caption text-muted-foreground">暂无任务环境</p>
      </Collapsible>
      <Collapsible appearance="plain" title="详情">
        <PropertyList>
          <PropertyRow label="任务编号" value={task.id} density="compact" readOnly />
          {task.parent && (
            <PropertyRow label="父任务" value={task.parent} density="compact" readOnly />
          )}
        </PropertyList>
      </Collapsible>
    </>
  );
});
