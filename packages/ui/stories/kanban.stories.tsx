import { usePersistCallback } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { RotateCcw } from '@batonai/ui/icons';
import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { KanbanDetailLoadExample } from './kanban-detail-load-example';
import { KanbanExample } from './kanban-example';
import { KanbanStateMatrix } from './kanban-state-matrix';

const meta = { title: 'Components/Kanban', tags: ['catalog'] } satisfies Meta;
export default meta;

function KanbanWorkbench() {
  const [revision, setRevision] = useState(0);
  const reset = usePersistCallback(() => setRevision((previous) => previous + 1));

  return (
    <CatalogPage
      title="任务看板"
      actions={
        <Button variant="ghost" size="sm" onClick={reset}>
          <RotateCcw aria-hidden="true" />
          重置样例
        </Button>
      }
    >
      <CatalogPanel title="交互预览">
        <div className="overflow-hidden rounded-lg border border-border bg-background">
          <KanbanExample key={revision} boardLabel="任务看板交互预览" workbench />
        </div>
      </CatalogPanel>
      <CatalogPanel title="状态对照">
        <KanbanStateMatrix key={revision} />
      </CatalogPanel>
      <CatalogPanel title="实际场景">
        <div className="min-w-0 overflow-hidden border-t border-divider">
          <KanbanExample
            key={`swimlanes-${revision}`}
            initialSwimlanes
            initialDetails
            boardLabel="任务看板泳道场景"
            workbench
          />
        </div>
      </CatalogPanel>
    </CatalogPage>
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
