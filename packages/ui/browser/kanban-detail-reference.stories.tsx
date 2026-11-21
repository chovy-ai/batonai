import { KanbanTaskDetail } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { ExampleTask } from '../stories/kanban-example-data';
import { KanbanExampleDetail } from '../stories/kanban-example-detail';
import { useKanbanExampleActions } from '../stories/use-kanban-example-actions';

const task: ExampleTask = {
  id: 'DEV-3',
  column: 'planned',
  lane: 'high',
  title: '整理本地服务重连方案',
  due: '2026-11-27',
  description: '补充断线后的重试提示和恢复流程。',
};
const noop = () => undefined;

function DetailFixture() {
  const [tasks, setItems] = useState<readonly ExampleTask[]>([task]);
  const actions = useKanbanExampleActions({
    items: tasks,
    setItems,
    grouping: 'priority',
    setFeedback: noop,
  });
  return (
    <div className="h-dvh">
      <KanbanExampleDetail
        id={task.id}
        task={tasks.find(({ id }) => id === task.id)}
        tasks={tasks}
        author="dev"
        readOnly={false}
        onBack={noop}
        onOpen={noop}
        onChange={actions.update}
        onCreate={actions.add}
        onComment={actions.comment}
        onDelete={actions.remove}
        onAddSubtask={actions.addSubtask}
      />
    </div>
  );
}

const meta = {
  title: 'Browser/Kanban Detail Reference',
  tags: ['!dev'],
  component: DetailFixture,
} satisfies Meta;
export default meta;
export const Detail: StoryObj<typeof meta> = {};

export const Loading: StoryObj<typeof meta> = {
  render: () => (
    <div className="h-dvh">
      <KanbanTaskDetail identifier={task.id} state="loading" onBack={noop} />
    </div>
  ),
};
export const LoadFailure: StoryObj<typeof meta> = {
  render: () => (
    <div className="h-dvh">
      <KanbanTaskDetail identifier={task.id} state="error" onBack={noop} onRetry={noop} />
    </div>
  ),
};
export const Missing: StoryObj<typeof meta> = {
  render: () => (
    <div className="h-dvh">
      <KanbanTaskDetail identifier="DEV-999999" state="missing" onBack={noop} />
    </div>
  ),
};
