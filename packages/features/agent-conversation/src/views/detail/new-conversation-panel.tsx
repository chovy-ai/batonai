import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  Banner,
  Button,
  ConversationWelcome,
  ConversationWelcomeSuggestions,
  conversationProviderIcons,
  DetailLayout,
  EmptyState,
  PageHeader,
} from '@batonai/ui/components';
import { ArrowLeft, MessageSquare, PanelRightClose, PanelRightOpen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { AgentMessageComposer } from '../composer/agent-message-composer';
import { providerLabels } from '../conversation-presentation';
import { NewConversationSidePanel } from '../side/new-conversation-side-panel';
import { newConversationPrompts } from './new-conversation-prompts';
import { NewConversationWorkspace } from './new-conversation-workspace';

interface NewConversationPanelProps {
  readonly draftKey: string;
  readonly onOpenList: () => void;
  readonly onDiscard: () => void;
}

export const NewConversationPanel = observer(function NewConversationPanel({
  draftKey,
  onOpenList,
  onDiscard,
}: NewConversationPanelProps) {
  const service = useService(IAgentConversationService);
  const draft = service.draft(draftKey);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [sideOpen, setSideOpen] = useState(Boolean(draft?.sidePending));
  const toggleSide = usePersistCallback(() => setSideOpen(!sideOpen));
  const fillPrompt = usePersistCallback((prompt: string) => {
    service.setText(draftKey, prompt);
    editorRef.current?.focus();
  });
  const retryProviders = usePersistCallback(() => service.loadProviders());
  const { providers, providersStatus, providersError } = service.providers;
  const chooseProvider = usePersistCallback((value: string) => {
    if (value === 'codex' || value === 'claude') {
      service.selectDraftProvider(draftKey, value);
    }
  });
  const providerOptions = useMemo(
    () =>
      (['codex', 'claude'] as const).map((value) => ({
        value,
        label: providerLabels[value],
        icon: conversationProviderIcons[value],
        disabled: !providers.some(({ provider, available }) => provider === value && available),
      })),
    [providers],
  );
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
  return (
    <DetailLayout
      bodyLayout="fill"
      inspectorTitle="右侧面板"
      inspectorOpen={sideOpen}
      onInspectorOpenChange={setSideOpen}
      inspector={
        sideOpen && (
          <NewConversationSidePanel draftKey={draftKey} blocked={Boolean(blockedReason)} />
        )
      }
      header={
        <PageHeader
          title="新对话"
          icon={<MessageSquare />}
          leading={
            <Button variant="ghost" size="icon-sm" aria-label="返回对话列表" onClick={onOpenList}>
              <ArrowLeft aria-hidden="true" />
            </Button>
          }
          actions={
            draft && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onDiscard}
                  disabled={draft.creating || draft.uncertain || Boolean(draft.conversationId)}
                >
                  丢弃草稿
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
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
              </>
            )
          }
        />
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
            provider={draft.provider}
            providers={providerOptions}
            onProviderChange={chooseProvider}
            providerDisabled={
              providersStatus !== 'ready' ||
              draft.creating ||
              draft.uncertain ||
              Boolean(draft.conversationId) ||
              service.composer(draftKey).savingPermission
            }
            composer={
              <AgentMessageComposer
                id={draftKey}
                editorRef={editorRef}
                blockedReason={blockedReason}
                accessory={<NewConversationWorkspace draftKey={draftKey} />}
              />
            }
            suggestions={
              <ConversationWelcomeSuggestions
                items={newConversationPrompts}
                onSelect={fillPrompt}
                disabled={draft.creating || draft.uncertain || Boolean(draft.conversationId)}
              />
            }
          />
        </>
      )}
    </DetailLayout>
  );
});
