import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  ConversationMessage,
  ConversationMessageActions,
  ConversationToolGroup,
  ConversationWorkToggle,
  RunStatus,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { Fragment, useState } from 'react';
import {
  type CompletionPosition,
  IAgentConversationService,
  type TurnRow,
} from '../../agent-conversation/agent-conversation.interface';
import { ConversationForkAction } from '../detail/conversation-fork-action';
import { ConversationInteraction } from '../interaction/conversation-interaction';
import { ConversationAttachment } from './conversation-attachment';
import { ConversationMessageMarkdown } from './conversation-message-markdown';
import { ConversationToolEntry } from './conversation-tool-entry';
import { useCompletionVisibility } from './use-completion-visibility';

interface ConversationTurnPanelProps {
  readonly conversationId: string;
  readonly turnId: string;
  readonly preservePosition: (detachFromEnd: boolean) => void;
  readonly onOpenConversation?: (id: string) => void;
}

function isWork(row: TurnRow, finalItemId: string | undefined): boolean {
  return row.type === 'tool_group' || (row.type === 'assistant_text' && row.id !== finalItemId);
}

export const ConversationTurnPanel = observer(function ConversationTurnPanel({
  conversationId,
  turnId,
  preservePosition,
  onOpenConversation,
}: ConversationTurnPanelProps) {
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const turn = conversation?.turns.get(turnId);
  const summary = service.list.summaries.get(conversationId);
  const position = summary?.completion;
  const unread = position?.turnId === turnId && position.seq > (summary?.readCompletionSeq ?? 0);
  const acknowledge = usePersistCallback((shown: CompletionPosition) => {
    service.markCompletionRead(conversationId, shown);
  });
  const completionRef = useCompletionVisibility(
    unread && turn?.turn.status === 'completed' ? position : undefined,
    acknowledge,
  );
  const [expanded, setExpanded] = useState<boolean>();
  const changeExpanded = usePersistCallback((next: boolean) => {
    preservePosition(!next);
    setExpanded(next);
  });
  if (!conversation || !turn) {
    return null;
  }
  const finalItemId = turn.finalItemId;
  const forkAction =
    onOpenConversation && turn.turn.status === 'completed' ? (
      <ConversationForkAction
        conversationId={conversationId}
        turnId={turnId}
        onOpen={onOpenConversation}
      />
    ) : null;
  const firstWork = turn.rows.findIndex((row) => isWork(row, finalItemId));
  const open = expanded ?? !turn.workCollapsed;
  const lastVisibleRow = turn.rows.findLast((row) => open || !isWork(row, finalItemId));
  const markdown = (text: string) => (
    <ConversationMessageMarkdown text={text} conversationId={conversationId} />
  );
  function renderRow(row: TurnRow) {
    if (row.type === 'user_message') {
      return renderUser(row.id);
    }
    if (row.type === 'interaction') {
      return <ConversationInteraction conversationId={conversationId} interactionId={row.id} />;
    }
    if (row.type === 'compaction') {
      return <ConversationToolEntry conversationId={conversationId} itemId={row.id} />;
    }
    if (row.type === 'tool_group') {
      return (
        <ConversationToolGroup key={row.ids[0]} label={`工具调用（${row.ids.length}）`}>
          {row.ids.map((id) => (
            <ConversationToolEntry key={id} conversationId={conversationId} itemId={id} />
          ))}
        </ConversationToolGroup>
      );
    }
    const item = conversation?.items.get(row.id);
    if (item?.kind === 'reasoning') {
      return <ConversationToolEntry key={row.id} conversationId={conversationId} itemId={row.id} />;
    }
    return (
      <ConversationMessage
        key={row.id}
        label="智能体回复"
        footer={
          row.id === finalItemId && (
            <ConversationMessageActions
              copyText={item?.text}
              copyLabel="复制回复"
              timestamp={turn?.turn.completedAt}
            >
              {forkAction}
            </ConversationMessageActions>
          )
        }
      >
        {(open || row.id !== finalItemId) &&
          row.reasoningIds.map((id) => (
            <ConversationToolEntry key={id} conversationId={conversationId} itemId={id} />
          ))}
        {item?.text && markdown(item.text)}
      </ConversationMessage>
    );
  }

  function renderUser(id: string) {
    const message = conversation?.messages.get(id)?.message;
    if (!message) {
      return null;
    }
    return (
      <ConversationMessage
        key={id}
        label="你的消息"
        variant="bubble"
        footer={
          <ConversationMessageActions
            copyText={message.text}
            copyLabel="复制消息"
            timestamp={message.createdAt}
            align="end"
          />
        }
      >
        {message.text.startsWith('> ')
          ? markdown(message.text)
          : message.text && <p className="whitespace-pre-wrap wrap-anywhere">{message.text}</p>}
        {message.files.map(({ fileId, name, mimeType }) => (
          <ConversationAttachment
            key={fileId}
            conversationId={conversationId}
            fileId={fileId}
            name={name}
            mimeType={mimeType}
          />
        ))}
        {message.paths.map(({ path }) => (
          <p className="wrap-anywhere" key={path}>
            {path}
          </p>
        ))}
      </ConversationMessage>
    );
  }

  return (
    <section className="grid min-w-0 gap-3" aria-label="对话轮次">
      {turn.rows.map((row, index) => (
        <Fragment key={row.type === 'tool_group' ? row.ids[0] : row.id}>
          {index === firstWork && turn.workCollapsed && (
            <ConversationWorkToggle label="工作过程" open={open} onOpenChange={changeExpanded} />
          )}
          {(open || !isWork(row, finalItemId)) &&
            (row === lastVisibleRow ? (
              <div ref={unread ? completionRef : undefined}>{renderRow(row)}</div>
            ) : (
              renderRow(row)
            ))}
        </Fragment>
      ))}
      {turn.showProcessing && (
        <div role="status">
          <RunStatus status="running" />
        </div>
      )}
      {!finalItemId && forkAction}
      {(turn.turn.status === 'failed' || turn.turn.status === 'interrupted') && (
        <div className="flex flex-wrap items-center gap-2">
          <RunStatus status={turn.turn.status} />
          {turn.turn.reason?.msg && (
            <span className="text-caption text-muted-foreground">{turn.turn.reason.msg}</span>
          )}
        </div>
      )}
    </section>
  );
});
