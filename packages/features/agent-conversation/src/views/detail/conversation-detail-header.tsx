import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, PageHeader, PathText, Tooltip } from '@batonai/ui/components';
import {
  ArrowLeft,
  Folder,
  Layers,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
} from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { ConversationResourcePicker } from '../side/conversation-resource-picker';
import { ConversationForkAction } from './conversation-fork-action';

interface ConversationDetailHeaderProps {
  readonly conversationId: string;
  readonly sideOpen: boolean;
  readonly onToggleSide: () => void;
  readonly onOpenList: () => void;
  readonly onOpenConversation: (id: string) => void;
}

export const ConversationDetailHeader = observer(function ConversationDetailHeader({
  conversationId,
  sideOpen,
  onToggleSide,
  onOpenList,
  onOpenConversation,
}: ConversationDetailHeaderProps) {
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const summary = service.list.summaries.get(conversationId) ?? conversation?.summary;
  const chooseDirectory = usePersistCallback(() => void service.chooseDirectory(conversationId));
  const compact = usePersistCallback(() => void service.compact(conversationId));
  const canFork = summary?.status === 'idle' && Boolean(conversation?.orderedTurnIds.length);
  return (
    <PageHeader
      title={conversationTitle(summary?.title)}
      icon={<MessageSquare />}
      leading={
        <Button variant="ghost" size="icon-sm" aria-label="返回对话列表" onClick={onOpenList}>
          <ArrowLeft aria-hidden="true" />
        </Button>
      }
      actions={
        <>
          {canFork && (
            <>
              <ConversationForkAction conversationId={conversationId} onOpen={onOpenConversation} />
              {!summary?.archived && (
                <Tooltip content="压缩对话上下文">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="压缩对话上下文"
                    onClick={compact}
                  >
                    <Layers aria-hidden="true" />
                  </Button>
                </Tooltip>
              )}
            </>
          )}
          {summary?.cwd && (
            <div className="hidden max-w-48 md:block">
              <PathText value={summary.cwd} />
            </div>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="选择工作目录"
            onClick={chooseDirectory}
            disabled={!summary || summary.archived || summary.status === 'running'}
          >
            <Folder aria-hidden="true" />
          </Button>
          {conversation && !service.isMissing(conversationId) && (
            <ConversationResourcePicker conversationId={conversationId} />
          )}
          {conversation && !service.isMissing(conversationId) && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={sideOpen ? '关闭会话资源' : '打开会话资源'}
              aria-expanded={sideOpen}
              onClick={onToggleSide}
            >
              {sideOpen ? (
                <PanelRightClose aria-hidden="true" />
              ) : (
                <PanelRightOpen aria-hidden="true" />
              )}
            </Button>
          )}
        </>
      }
    />
  );
});
