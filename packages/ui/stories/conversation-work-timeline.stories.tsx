import {
  ConversationCompactionDivider,
  ConversationFileChangeEntry,
  ConversationMarkdown,
  ConversationMessage,
  ConversationToolDetails,
  ConversationTurnBlock,
  ConversationWorkTimeline,
  ProgressRing,
  SidebarTree,
  SidebarTreeItem,
  SidebarTreeSection,
} from '@batonai/ui/components';
import { Folder, Inbox, Pin, Sparkle } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';

const meta = { title: 'Components/ExecutionStream', tags: ['catalog'] } satisfies Meta;
export default meta;

function ExecutionStreamCatalog() {
  const [activeNav, setActiveNav] = useState('all');

  return (
    <CatalogPage title="执行流与看板辅助组件">
      <CatalogPanel title="执行回合与工具时间线">
        <div className="max-w-2xl rounded-lg border border-border bg-card p-4">
          <ConversationTurnBlock
            defaultWorkOpen
            workToggle={{
              label: '已处理 1m 24s',
              summary: '修改了文件并执行了命令',
              timestamp: '今天 14:22',
            }}
            work={
              <ConversationWorkTimeline>
                <ConversationToolDetails
                  title="Shell"
                  command="cd daemon && go test ./internal/modules/issue/..."
                  output="ok  github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
                />
                <ConversationFileChangeEntry
                  files={[
                    {
                      path: '/Users/dev/batonai/packages/ui/src/components/kanban/kanban-task-card.tsx',
                      stats: { additions: 38, deletions: 12 },
                    },
                  ]}
                />
                <ConversationCompactionDivider />
              </ConversationWorkTimeline>
            }
          >
            <ConversationMessage label="智能体回复">
              <ConversationMarkdown text="已完成看板任务卡片排布调整，并通过 `go test` 与 `vitest` 验证。" />
            </ConversationMessage>
          </ConversationTurnBlock>
        </div>
      </CatalogPanel>

      <CatalogPanel title="子任务进度环与工作区导航树">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex items-center gap-6 rounded-lg border border-border bg-card p-4">
            <ProgressRing completed={0} total={4} showText />
            <ProgressRing
              completed={2}
              total={5}
              size={12}
              strokeWidth={1.5}
              density="compact"
              showText
            />
            <ProgressRing completed={4} total={4} showText />
          </div>
          <div className="h-64 overflow-hidden rounded-lg border border-border">
            <SidebarTree label="任务导航示例">
              <SidebarTreeSection title="视图">
                <SidebarTreeItem
                  label="全部任务"
                  icon={<Inbox />}
                  count={14}
                  active={activeNav === 'all'}
                  onClick={() => setActiveNav('all')}
                />
                <SidebarTreeItem
                  label="我的智能体"
                  icon={<Sparkle />}
                  count={3}
                  active={activeNav === 'agents'}
                  onClick={() => setActiveNav('agents')}
                />
              </SidebarTreeSection>
              <SidebarTreeSection title="置顶">
                <SidebarTreeItem
                  label="BAT-142 下沉执行流组件"
                  icon={<Pin />}
                  active={activeNav === 'pin-1'}
                  onClick={() => setActiveNav('pin-1')}
                />
              </SidebarTreeSection>
              <SidebarTreeSection title="项目">
                <SidebarTreeItem
                  label="BatonAI Desktop"
                  icon={<Folder />}
                  count={9}
                  active={activeNav === 'proj-1'}
                  onClick={() => setActiveNav('proj-1')}
                />
              </SidebarTreeSection>
            </SidebarTree>
          </div>
        </div>
      </CatalogPanel>
    </CatalogPage>
  );
}

export const Workbench: StoryObj<typeof meta> = {
  render: () => <ExecutionStreamCatalog />,
};
