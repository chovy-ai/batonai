import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  DetailLayout,
  PageHeader,
  PropertyList,
  PropertyRow,
  TruncatedText,
  useConversationSplitContext,
} from '@batonai/ui/components';
import { ArrowLeft, PanelLeft, PanelRight } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentChatContent } from './agent-chat-content';

const resourcesByTab = new WeakMap<object, ReadonlySet<string>>();

export const AgentChatDetail = observer(function AgentChatDetail({
  agentId,
  sessionId,
  tabScope,
  listOpen,
  onBack,
  onOpenAgents,
  onLeaveMissing,
  onShowList,
  onToggleList,
  onCreated,
}: {
  readonly agentId: string;
  readonly sessionId?: string;
  readonly tabScope: object;
  readonly listOpen: boolean;
  readonly onBack: () => void;
  readonly onOpenAgents: () => void;
  readonly onLeaveMissing: () => void;
  readonly onShowList: () => void;
  readonly onToggleList?: () => void;
  readonly onCreated: (id: string) => void;
}) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const chat = sessionId ? service.chats(agentId).sessions.get(sessionId) : undefined;
  const missing = Boolean(sessionId && service.isChatMissing(sessionId));
  const cwd = sessionId ? chat?.cwd : service.newChat(agentId).cwd;
  const sessionKey = sessionId ? `agent-session:${sessionId}` : `agent-chat-new:${agentId}`;
  const singlePane = useConversationSplitContext()?.isSinglePane;
  const [resources, setResources] = useState(() => resourcesByTab.get(tabScope));
  const resourcesAvailable = Boolean(agent) && !missing;
  const resourcesOpen = resourcesAvailable && Boolean(resources?.has(sessionKey));
  const changeResources = usePersistCallback((open: boolean) => {
    const next = new Set(resources);
    if (open) {
      next.add(sessionKey);
    } else {
      next.delete(sessionKey);
    }
    resourcesByTab.set(tabScope, next);
    setResources(next);
  });
  const toggleResources = usePersistCallback(() => changeResources(!resourcesOpen));

  return (
    <DetailLayout
      bodyLayout="fill"
      headerPlacement="content"
      inspectorDivider="inline"
      inspectorSurface="canvas"
      inspectorTitle="对话资源"
      inspectorOpen={resourcesOpen}
      onInspectorOpenChange={changeResources}
      inspector={
        <PropertyList>
          <PropertyRow label="智能体" value={agent?.name} />
          <PropertyRow label="工作目录" value={cwd} />
        </PropertyList>
      }
      header={
        <PageHeader
          title={chat?.title || t(sessionId ? 'chatTitle' : 'chatNew')}
          leading={
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={singlePane ? '返回对话列表' : '返回智能体'}
                onClick={singlePane ? onShowList : onBack}
              >
                <ArrowLeft aria-hidden="true" />
              </Button>
              {!singlePane && onToggleList && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={listOpen ? '收起对话列表' : '展开对话列表'}
                  aria-expanded={listOpen}
                  onClick={onToggleList}
                >
                  <PanelLeft aria-hidden="true" />
                </Button>
              )}
              {agent?.name && (
                <span className="hidden max-w-36 truncate text-label text-muted-foreground @md:block">
                  <TruncatedText text={agent.name} focusable={false} />
                </span>
              )}
            </>
          }
          actions={
            resourcesAvailable && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={resourcesOpen ? '收起对话资源' : '展开对话资源'}
                aria-expanded={resourcesOpen}
                onClick={toggleResources}
              >
                <PanelRight aria-hidden="true" />
              </Button>
            )
          }
        />
      }
    >
      <AgentChatContent
        agentId={agentId}
        sessionId={sessionId}
        tabScope={tabScope}
        onOpenAgents={onOpenAgents}
        onLeaveMissing={onLeaveMissing}
        onCreated={onCreated}
      />
    </DetailLayout>
  );
});
