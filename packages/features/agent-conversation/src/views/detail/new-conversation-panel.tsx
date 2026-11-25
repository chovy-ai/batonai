import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  Banner,
  Button,
  ConversationWelcome,
  DetailLayout,
  EmptyState,
  Tooltip,
  useConversationSplitContext,
} from '@batonai/ui/components';
import { ArrowLeft, PanelRightClose, PanelRightOpen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { AgentMessageComposer } from '../composer/agent-message-composer';
import { NewConversationSidePanel } from '../side/new-conversation-side-panel';

interface NewConversationPanelProps {
  readonly draftKey: string;
  readonly landing?: boolean;
  readonly onOpenList: () => void;
  readonly onDiscard: () => void;
}

export const NewConversationPanel = observer(function NewConversationPanel({
  draftKey,
  landing,
  onOpenList,
  onDiscard,
}: NewConversationPanelProps) {
  const service = useService(IAgentConversationService);
  const split = useConversationSplitContext();
  const draft = service.draft(draftKey);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [sideOpen, setSideOpen] = useState(Boolean(draft?.sidePending));
  const toggleSide = usePersistCallback(() => setSideOpen(!sideOpen));
  const retryProviders = usePersistCallback(() => service.loadProviders());
  const { providers, providersStatus, providersError } = service.providers;
  const available = providers.some(
    ({ provider, available }) => provider === draft?.provider && available,
  );
  const providerUnavailable = {
    idle: '正在读取智能体',
    loading: '正在读取智能体',
    error: '重试加载智能体后可发送消息',
    ready: available ? undefined : '请选择可用的智能体',
  }[providersStatus];
  const blockedReason = !draft?.cwd
    ? '先选择工作目录'
    : draft.conversationId
      ? undefined
      : providerUnavailable;
  const showBack = Boolean(split?.isSinglePane);
  const showDiscard = Boolean(draft && !landing);

  return (
    <DetailLayout
      bodyLayout="fill"
      headerPlacement="content"
      inspectorPadding="none"
      inspectorTitle="右侧面板"
      inspectorOpen={sideOpen}
      onInspectorOpenChange={setSideOpen}
      inspector={
        sideOpen && (
          <NewConversationSidePanel draftKey={draftKey} blocked={Boolean(blockedReason)} />
        )
      }
      header={
        (showBack || draft) && (
          <div className="flex h-(--baton-page-header-height) shrink-0 items-center justify-between gap-2 px-3">
            <div className="flex items-center gap-1">
              {showBack && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="返回对话列表"
                  onClick={onOpenList}
                >
                  <ArrowLeft aria-hidden="true" />
                </Button>
              )}
            </div>
            {draft && (
              <div className="flex items-center gap-1">
                {showDiscard && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={onDiscard}
                    disabled={draft.creating || draft.uncertain || Boolean(draft.conversationId)}
                  >
                    丢弃草稿
                  </Button>
                )}
                <Tooltip content={sideOpen ? '收起右侧面板' : '展开右侧面板'}>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={sideOpen ? '关闭右侧面板' : '打开右侧面板'}
                    aria-expanded={sideOpen}
                    onClick={toggleSide}
                  >
                    {sideOpen ? (
                      <PanelRightClose aria-hidden="true" />
                    ) : (
                      <PanelRightOpen aria-hidden="true" />
                    )}
                  </Button>
                </Tooltip>
              </div>
            )}
          </div>
        )
      }
    >
      {!draft ? (
        <EmptyState title="草稿已关闭" action={<Button onClick={onOpenList}>返回对话</Button>} />
      ) : (
        <>
          {providersStatus === 'error' && (
            <Banner
              variant="warning"
              title="无法加载智能体"
              description={providersError?.message}
              action={
                <Button variant="outline" size="xs" onClick={retryProviders}>
                  重试
                </Button>
              }
            />
          )}
          <ConversationWelcome
            title="准备就绪，今天想推进什么？"
            composer={
              <AgentMessageComposer
                id={draftKey}
                editorRef={editorRef}
                blockedReason={blockedReason}
              />
            }
          />
        </>
      )}
    </DetailLayout>
  );
});
