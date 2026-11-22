import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Alert, Button, ConversationLayout, Empty, Spinner } from '@batonai/ui/components';
import { ArrowLeft } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useRef } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { ConversationDock } from '../detail/conversation-dock';
import { ConversationTranscript } from '../transcript/conversation-transcript';

interface SideConversationProps {
  readonly conversationId: string;
  readonly tabScope: object;
  readonly onBack: () => void;
}

export const SideConversation = observer(function SideConversation({
  conversationId,
  tabScope,
  onBack,
}: SideConversationProps) {
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const summary = service.list.summaries.get(conversationId) ?? conversation?.summary;
  const editor = useRef<HTMLTextAreaElement>(null);
  const retry = usePersistCallback(() => service.retry(conversationId));
  return (
    <section aria-label="旁支对话" className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <Button aria-label="返回旁支列表" size="icon-xs" variant="ghost" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
        </Button>
        <h3 className="truncate text-label font-medium">{conversationTitle(summary?.title)}</h3>
      </div>
      {summary?.side?.quote && (
        <blockquote className="baton-scrollbar max-h-36 overflow-auto whitespace-pre-wrap break-words rounded-md border-s-2 border-border px-2 py-1.5 text-caption text-muted-foreground">
          {summary.side.quote}
        </blockquote>
      )}
      {service.isMissing(conversationId) && <Empty title="找不到这条旁支" density="compact" />}
      {conversation?.sync.status === 'loading' && <Spinner aria-label="读取旁支对话" />}
      {conversation?.sync.status === 'error' && (
        <Alert
          variant="destructive"
          title="无法读取旁支"
          action={
            <Button size="xs" variant="outline" onClick={retry}>
              重试
            </Button>
          }
          announce
        >
          {conversation.sync.error.message}
        </Alert>
      )}
      {conversation &&
        (conversation.sync.status === 'live' || conversation.sync.status === 'catching_up') && (
          <div className="h-144 max-h-dvh min-h-64 min-w-0">
            <ConversationLayout
              transcript={
                <ConversationTranscript conversationId={conversationId} tabScope={tabScope} />
              }
              composer={
                <ConversationDock
                  conversationId={conversationId}
                  editorRef={editor}
                  readOnly={summary?.archived}
                />
              }
            />
          </div>
        )}
    </section>
  );
});
