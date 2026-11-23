import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  Banner,
  Button,
  ConversationLayout,
  ConversationSelection,
  DetailLayout,
  EmptyState,
  Skeleton,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useRef } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { ConversationSidePanel } from '../side/conversation-side-panel';
import { useConversationSide } from '../side/use-conversation-side';
import { ConversationTranscript } from '../transcript/conversation-transcript';
import { ConversationDetailHeader } from './conversation-detail-header';
import { ConversationDock } from './conversation-dock';

interface ConversationDetailProps {
  readonly conversationId: string;
  readonly tabScope: object;
  readonly onOpenList: () => void;
  readonly onOpenConversation: (id: string) => void;
}

export const ConversationDetail = observer(function ConversationDetail({
  conversationId,
  tabScope,
  onOpenList,
  onOpenConversation,
}: ConversationDetailProps) {
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const summary = service.list.summaries.get(conversationId) ?? conversation?.summary;
  const sideLayout = service.sideLayout(conversationId);
  const sideOpen = sideLayout.open;
  const changeSide = usePersistCallback((open: boolean) =>
    service.setSideOpen(conversationId, open),
  );
  const side = useConversationSide(conversationId);
  const toggleSide = usePersistCallback(() => changeSide(!sideOpen));
  const sync = conversation?.sync;
  const retry = usePersistCallback(() => service.retry(conversationId));
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const quote = usePersistCallback((text: string) => {
    service.setQuote(conversationId, text);
    const editor = editorRef.current;
    const end = editor?.textLength ?? 0;
    editor?.focus();
    editor?.setSelectionRange(end, end);
  });
  const missing = service.isMissing(conversationId);
  const canShowComposer =
    conversation &&
    sync?.status !== 'loading' &&
    (sync?.status !== 'error' || conversation.seq > 0);
  const canUseSelection = canShowComposer && !summary?.archived;
  const selection = canUseSelection ? { onQuote: quote, onSide: side.quote } : undefined;
  const blockedReason = sync?.status === 'error' ? '恢复同步后可发送消息' : undefined;
  const forkOrigin = summary?.fork;
  const openForkSource = usePersistCallback(() => {
    if (forkOrigin) {
      onOpenConversation(forkOrigin.sourceConversationId);
    }
  });
  const parentId = summary?.parentConversationId;
  const openParent = usePersistCallback(() => {
    if (parentId) {
      onOpenConversation(parentId);
    }
  });
  return (
    <DetailLayout
      bodyLayout="fill"
      inspectorTitle="会话资源"
      inspectorOpen={sideOpen}
      inspectorExpanded={sideLayout.expanded}
      onInspectorOpenChange={changeSide}
      inspector={
        <ConversationSidePanel conversationId={conversationId} tabScope={tabScope} side={side} />
      }
      header={
        <ConversationDetailHeader
          conversationId={conversationId}
          sideOpen={sideOpen}
          onToggleSide={toggleSide}
          onOpenList={onOpenList}
          onOpenConversation={onOpenConversation}
        />
      }
    >
      {missing ? (
        <EmptyState
          title="找不到这条对话"
          action={<Button onClick={onOpenList}>返回对话</Button>}
        />
      ) : (
        <>
          {forkOrigin && (
            <Banner
              variant="info"
              title="从已有回合分叉"
              action={
                <Button size="xs" variant="outline" onClick={openForkSource}>
                  打开来源对话
                </Button>
              }
            />
          )}
          {parentId && (
            <Banner
              variant="info"
              title={`由「${conversationTitle(service.list.summaries.get(parentId)?.title)}」派出`}
              action={
                <Button size="xs" variant="outline" onClick={openParent}>
                  打开父对话
                </Button>
              }
            />
          )}
          {summary?.archived && <Banner variant="neutral" title="此对话已归档" />}
          {sync?.status === 'error' && (
            <Banner
              variant="destructive"
              title="无法同步对话"
              description={sync.error.message}
              action={
                <Button variant="outline" size="xs" onClick={retry}>
                  重试
                </Button>
              }
            />
          )}
          {sync?.status === 'catching_up' && (
            <Banner variant="info" title="正在同步对话…" loading />
          )}
          {(!sync || sync.status === 'loading') && (
            <div
              role="status"
              aria-label="正在加载对话"
              className="mx-auto w-full max-w-(--baton-reading-width) space-y-3 px-4 py-6"
            >
              <Skeleton shape="row" />
              <Skeleton shape="block" />
            </div>
          )}
          {conversation && sync?.status !== 'loading' && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1">
                <ConversationLayout
                  transcript={
                    <ConversationSelection {...selection}>
                      <ConversationTranscript
                        conversationId={conversationId}
                        tabScope={tabScope}
                        onOpenConversation={onOpenConversation}
                      />
                    </ConversationSelection>
                  }
                  composer={
                    canShowComposer && (
                      <ConversationDock
                        conversationId={conversationId}
                        editorRef={editorRef}
                        readOnly={summary?.archived}
                        blockedReason={blockedReason}
                        onTransferQueued={side.transfer}
                      />
                    )
                  }
                />
              </div>
            </div>
          )}
        </>
      )}
    </DetailLayout>
  );
});
