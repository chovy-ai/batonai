import { i18n } from '@batonai/ui';
import { AppShell, IconRail, IconRailItem, TooltipProvider } from '@batonai/ui/components';
import {
  BookOpen,
  Bot,
  Inbox,
  MessageSquare,
  Search,
  Settings,
  SquareKanban,
} from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AppTopBar } from '../../../apps/desktop/src/renderer/app-top-bar';
import { PageContainer } from '../../../apps/desktop/src/renderer/ui-configuration/views/page-container';
import { InstantiationContext } from '../../../packages/bedrock/src/di/context.web';
import { CreateIssueDialog } from '../../../packages/features/task-board/src/views/shared/create-issue-dialog';
import { createDesktopPreview } from './desktop-preview';
import { fixture, prepare } from './fixtures';
import '@batonai/ui/styles.css';

const params = new URLSearchParams(location.search);
const scene = params.get('scene') ?? 'board';
document.documentElement.dataset.theme = params.get('theme') === 'dark' ? 'dark' : 'light';
i18n.setLocale('en-US');
await prepare(scene);
const desktop = createDesktopPreview(scene);
const Preview = observer(function Preview() {
  const [createOpen, setCreateOpen] = useState(scene.startsWith('create'));
  return (
    <InstantiationContext instantiationService={desktop.container}>
      <div
        aria-hidden="true"
        style={{ position: 'fixed', top: 14, left: 14, display: 'flex', gap: 8, zIndex: 60 }}
      >
        {['#ff5f57', '#febc2e', '#28c840'].map((background) => (
          <span
            key={background}
            style={{ width: 12, height: 12, borderRadius: '50%', background }}
          />
        ))}
      </div>
      <AppShell
        titleBarInset="mac"
        rail={
          <IconRail footer={<IconRailItem label="Settings" icon={<Settings />} />}>
            {[
              [MessageSquare, 'Chat'],
              [Search, 'Search'],
              [Inbox, 'Inbox'],
              [SquareKanban, 'Tasks'],
              [Bot, 'Agents'],
              [BookOpen, 'Skills'],
            ].map(([Icon, label]) => (
              <IconRailItem
                key={label as string}
                label={label as string}
                icon={<Icon />}
                active={label === 'Tasks'}
              />
            ))}
          </IconRail>
        }
        topBar={
          <AppTopBar
            panelId="task-board-acceptance"
            showSidebarToggle
            sidebarOpen={fixture.service.board.workPanelOpen}
            onToggleSidebar={() => fixture.service.toggleWorkPanel()}
            onOpenSettings={() => {}}
          />
        }
      >
        <PageContainer panelId="task-board-acceptance" />
      </AppShell>
      <TooltipProvider>
        <CreateIssueDialog open={createOpen} onOpenChange={setCreateOpen} />
      </TooltipProvider>
    </InstantiationContext>
  );
});
const root = document.getElementById('root');
if (!root) {
  throw new Error('Missing preview root');
}
createRoot(root).render(<Preview />);
