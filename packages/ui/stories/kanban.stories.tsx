import { usePersistCallback } from '@batonai/ui';
import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ComponentWorkbench } from './component-workbench';
import { KanbanDetailLoadExample } from './kanban-detail-load-example';
import { KanbanExample } from './kanban-example';
import { KanbanStateMatrix } from './kanban-state-matrix';

const meta = { title: 'Components/Kanban', tags: ['catalog'] } satisfies Meta;
export default meta;

function KanbanWorkbench() {
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const reset = usePersistCallback(() => {
    setMessage('');
    setRevision((previous) => previous + 1);
  });

  return (
    <ComponentWorkbench
      title="任务看板"
      status={message}
      onReset={reset}
      preview={<KanbanExample key={revision} boardLabel="任务看板交互预览" onAction={setMessage} />}
      matrix={<KanbanStateMatrix key={revision} />}
      scenario={
        <KanbanExample
          key={`swimlanes-${revision}`}
          initialSwimlanes
          initialDetails
          boardLabel="任务看板泳道场景"
          onAction={setMessage}
        />
      }
    />
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <KanbanWorkbench /> };

const taskDetailLandmark: Decorator = (Story) => (
  <main>
    <Story />
  </main>
);

export const TaskDetail: StoryObj<typeof meta> = {
  name: '任务详情',
  decorators: [taskDetailLandmark],
  render: () => <KanbanExample initialTaskId="BTN-121" />,
};

export const TaskDetailReadOnly: StoryObj<typeof meta> = {
  name: '只读任务详情',
  decorators: [taskDetailLandmark],
  render: () => <KanbanExample initialTaskId="BTN-121" readOnly />,
};

export const TaskDetailLoading: StoryObj<typeof meta> = {
  name: '任务详情加载中',
  decorators: [taskDetailLandmark],
  render: () => <KanbanDetailLoadExample initialState="loading" />,
};

export const TaskDetailError: StoryObj<typeof meta> = {
  name: '任务详情加载失败',
  decorators: [taskDetailLandmark],
  render: () => <KanbanDetailLoadExample initialState="error" />,
};

export const TaskDetailMissing: StoryObj<typeof meta> = {
  name: '任务不存在',
  decorators: [taskDetailLandmark],
  render: () => <KanbanDetailLoadExample initialState="missing" />,
};
