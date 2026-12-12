import { WorkspaceConnectionBadge, WorkspaceRightPanel } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta = { title: 'Layout/WorkspaceLayout' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const LABELS = {
  subtasks: '子任务',
  diff: '改动',
  files: '文件',
  preview: '预览',
  terminal: '终端',
  close: '关闭',
  maximize: '最大化',
  restore: '还原',
  resize: '调整右侧面板宽度',
  placeholderTitle: '面板占位',
  placeholderDescription: '此面板在 P0 阶段保留外观。',
} as const;

export const RightPanel: Story = {
  render: function RenderRightPanel() {
    const [tab, setTab] = useState<'subtasks' | 'diff' | 'files' | 'preview' | 'terminal'>(
      'subtasks',
    );
    const [width, setWidth] = useState(480);
    const [maximized, setMaximized] = useState(false);
    return (
      <div className="flex h-96 border">
        <div className="flex flex-1 flex-col justify-between p-4">
          <p className="text-sm text-muted-foreground">主画布区域</p>
          <WorkspaceConnectionBadge status="connected" label="本地服务已连接" />
        </div>
        <WorkspaceRightPanel
          open
          activeTab={tab}
          width={width}
          maximized={maximized}
          labels={LABELS}
          onSelectTab={setTab}
          onClose={() => {}}
          onWidthChange={setWidth}
          onToggleMaximized={() => setMaximized((prev) => !prev)}
          subtasksContent={<p className="p-4 text-sm text-muted-foreground">暂无子任务</p>}
        />
      </div>
    );
  },
};
