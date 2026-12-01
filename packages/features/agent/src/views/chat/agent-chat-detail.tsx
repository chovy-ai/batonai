import { useService } from '@batonai/bedrock/di/react';
import {
  DelegationComposer,
  DelegationEntry,
  DelegationRunningBar,
} from '@batonai/delegation-base/views';
import { SessionTranscript, useConversationQuoteSource } from '@batonai/session-base/views';
import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  type ComposerEditorHandle,
  ConversationLayout,
  ConversationSelection,
  DetailLayout,
  PageHeader,
  PropertyList,
  PropertyRow,
  TruncatedText,
  useConversationSplitContext,
} from '@batonai/ui/components';
import { ArrowLeft, PanelLeft, PanelRight } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useRef, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { AgentNewChatPage } from './agent-new-chat-page';
import { useAgentChatComposerContext } from './use-agent-chat-composer-context';

const slots = { delegation: DelegationEntry };

export const AgentChatDetail = observer(function AgentChatDetail({
  agentId,
  sessionId,
  tabScope,
  listOpen,
  onBack,
  onShowList,
  onToggleList,
  onCreated,
}: {
  readonly agentId: string;
  readonly sessionId?: string;
  readonly tabScope: object;
  readonly listOpen: boolean;
  readonly onBack: () => void;
  readonly onShowList: () => void;
  readonly onToggleList: () => void;
  readonly onCreated: (id: string) => void;
}) {
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const chat = sessionId ? service.chats(agentId).sessions.get(sessionId) : undefined;
  const cwd = sessionId ? chat?.cwd : service.newChat(agentId).cwd;
  const sessionKey = sessionId ? `agent-session:${sessionId}` : `agent-chat-new:${agentId}`;
  const singlePane = useConversationSplitContext()?.isSinglePane;
  const readOnly = Boolean(agent?.archivedAt || chat?.archived);
  const editorRef = useRef<ComposerEditorHandle>(null);
  const settings = useAgentChatComposerContext(agentId, sessionId);
  const quote = usePersistCallback((text: string) => {
    if (sessionId && !readOnly) {
      service.setChatQuote(sessionId, text);
      editorRef.current?.focus({ preventScroll: true });
    }
  });
  const quoteSource = useConversationQuoteSource(sessionKey, quote);
  const [resourcesFor, setResourcesFor] = useState<string>();
  const resourcesOpen = resourcesFor === sessionKey;
  const changeResources = usePersistCallback((open: boolean) =>
    setResourcesFor(open ? sessionKey : undefined),
  );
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
          title={chat?.title || '新对话'}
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
              {!singlePane && (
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
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={resourcesOpen ? '收起对话资源' : '展开对话资源'}
              aria-expanded={resourcesOpen}
              onClick={toggleResources}
            >
              <PanelRight aria-hidden="true" />
            </Button>
          }
        />
      }
    >
      {sessionId ? (
        <ConversationLayout
          key={sessionKey}
          transcript={
            <ConversationSelection
              transcriptRef={quoteSource.transcriptRef}
              onQuote={readOnly ? undefined : quoteSource.capture}
            >
              <SessionTranscript
                sessionKey={sessionKey}
                tabScope={tabScope}
                editorRef={editorRef}
                slots={slots}
                readOnly={readOnly}
              />
            </ConversationSelection>
          }
          composer={
            <>
              <DelegationRunningBar kind="agent" id={sessionId} />
              <DelegationComposer
                sessionKey={sessionKey}
                readOnly={readOnly}
                context={settings}
                editorRef={editorRef}
                onJumpToQuote={quoteSource.jump}
              />
            </>
          }
        />
      ) : (
        <AgentNewChatPage agentId={agentId} onOpen={onCreated} />
      )}
    </DetailLayout>
  );
});
