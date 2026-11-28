import { InstantiationContext } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { AppShell, Button, IconRail, IconRailItem, TabBar } from '@batonai/ui/components';
import {
  BookOpen,
  Bot,
  Inbox,
  MessageSquare,
  PanelLeft,
  Search,
  Settings,
  SquareKanban,
} from '@batonai/ui/icons';
import { memo, useEffect, useState } from 'react';
import { AgentDetailPage } from '../src/views/detail/agent-detail-page';
import type { AgentSettingsSection } from '../src/views/settings/use-agent-settings';
import type { AgentConfigFixture } from './agent-config-fixture';

const tabs = [
  { id: 'agents', title: '智能体', icon: <Bot /> },
  { id: 'detail', title: '代码审查员', icon: <Bot /> },
];
const noop = () => {};
const history = { canGoBack: true, canGoForward: false, onBack: noop, onForward: noop };
export const AgentConfigScene = memo(function AgentConfigScene({
  fixture,
  initialSection,
}: {
  fixture: AgentConfigFixture;
  initialSection?: AgentSettingsSection;
}) {
  const [conversationRequested, setConversationRequested] = useState(false);
  const start = usePersistCallback(() => setConversationRequested(true));
  useEffect(() => () => fixture.dispose(), [fixture]);
  return (
    <InstantiationContext instantiationService={fixture.container}>
      <AppShell
        titleBarInset="mac"
        topBar={
          <TabBar
            density="task"
            tabs={tabs}
            activeId="detail"
            onSelect={noop}
            onClose={noop}
            onCloseOthers={noop}
            onNewTab={noop}
            history={history}
            leading={
              <Button size="icon-sm" variant="ghost" aria-label="切换侧栏">
                <PanelLeft />
              </Button>
            }
          />
        }
        rail={
          <IconRail footer={<IconRailItem label="设置" icon={<Settings />} />}>
            <IconRailItem label="对话" icon={<MessageSquare />} />
            <IconRailItem label="搜索" icon={<Search />} />
            <IconRailItem label="收件箱" icon={<Inbox />} />
            <IconRailItem label="任务" icon={<SquareKanban />} />
            <IconRailItem label="智能体" icon={<Bot />} active />
            <IconRailItem label="技能" icon={<BookOpen />} />
          </IconRail>
        }
      >
        <AgentDetailPage
          agentId={fixture.agentId}
          initialSettingsSection={initialSection}
          onOpenList={noop}
          onDuplicate={noop}
          onOpenSkill={noop}
          onStartConversation={start}
        />
        {conversationRequested && <p role="status">视觉场景已收到发起对话事件</p>}
      </AppShell>
    </InstantiationContext>
  );
});
