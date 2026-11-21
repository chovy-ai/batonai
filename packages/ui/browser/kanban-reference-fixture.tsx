import { memo } from 'react';
import { KanbanExampleBoard } from '../stories/kanban-example-board';
import { type ExampleTask, initialProperties } from '../stories/kanban-example-data';

// The local Multica dev workspace creates the first two tasks as part of startup.
// The other six fixtures use the same fields and ordering as the reference capture.
const columns = [
  { id: 'backlog', label: '待规划' },
  { id: 'planned', label: '待办' },
  { id: 'doing', label: '进行中' },
  { id: 'review', label: '审核中' },
  { id: 'blocked', label: '已阻塞' },
  { id: 'done', label: '已完成' },
];
const lanes = [{ id: 'none', label: '未分配' }];
const fixture: readonly ExampleTask[] = [
  { id: 'DEV-8', column: 'planned', lane: 'high', title: '整理重连测试记录' },
  {
    id: 'DEV-3',
    column: 'planned',
    lane: 'high',
    title: '整理本地服务重连方案',
    due: '2026-11-27',
    description: '补充断线后的重试提示和恢复流程。',
  },
  { id: 'DEV-1', column: 'planned', lane: 'normal', title: 'Fixture: issue list and board' },
  { id: 'DEV-5', column: 'doing', lane: 'normal', title: '补齐桌面窗口的键盘焦点顺序' },
  { id: 'DEV-4', column: 'doing', lane: 'high', title: '校验智能体中断后恢复的任务进度' },
  { id: 'DEV-2', column: 'doing', lane: 'normal', title: 'Fixture: dedicated issue window' },
  {
    id: 'DEV-6',
    column: 'review',
    lane: 'normal',
    title: '检查任务列表的窄屏布局',
    due: '2026-11-30',
  },
  { id: 'DEV-7', column: 'done', lane: 'normal', title: '统一任务入口文案' },
];
const ignore = () => undefined;

const properties = initialProperties(false);

export const KanbanReferenceFixture = memo(function KanbanReferenceFixture({
  swimlanes = false,
}: {
  swimlanes?: boolean;
}) {
  return (
    <div className="h-dvh" lang="zh-Hans">
      <KanbanExampleBoard
        label="任务看板对照"
        columnsInView={columns}
        lanesInView={lanes}
        tasks={fixture}
        allTasks={fixture}
        grouping={swimlanes ? 'assignee' : 'priority'}
        ordered={false}
        swimlanes={swimlanes}
        properties={properties}
        readOnly={false}
        onCardMove={ignore}
        onColumnMove={ignore}
        onSwimlaneMove={ignore}
        onCreate={ignore}
        onOpen={ignore}
        onUpdate={ignore}
        onAddSubtask={ignore}
        onDelete={ignore}
        onComment={ignore}
        onHideColumn={ignore}
      />
    </div>
  );
});
