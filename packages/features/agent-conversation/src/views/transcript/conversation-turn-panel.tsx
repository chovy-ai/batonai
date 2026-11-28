import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationTurnBlock,
  ConversationWorkDisclosure,
  ConversationWorkToggle,
} from '@batonai/ui/components';
import { Wrench } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { Fragment, useState } from 'react';
import {
  type CompletionPosition,
  IAgentConversationService,
  type TurnRow,
} from '../../agent-conversation/agent-conversation.interface';
import {
  formatMessageTimestamp,
  formatTurnDuration,
  summarizeTurnWork,
} from '../conversation-presentation';
import { ConversationForkAction } from '../detail/conversation-fork-action';
import { conversationMessages } from '../i18n';
import { ConversationTurnRow } from './conversation-turn-row';
import { ConversationWorkSummary } from './conversation-work-summary';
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

function visibleTurnRows(
  rows: readonly TurnRow[],
  messages: ReadonlyMap<string, { readonly message: { readonly kind?: string } }>,
): readonly TurnRow[] {
  return rows.filter(
    (row) => row.type !== 'user_message' || messages.get(row.id)?.message.kind !== 'delegation',
  );
}

function showTurnFallbackFork(rows: readonly TurnRow[], finalItemId: string | undefined): boolean {
  if (finalItemId) {
    return false;
  }
  return !(rows.length > 0 && rows.every((row) => row.type === 'compaction'));
}

function collectWorkKinds(
  rows: readonly TurnRow[],
  items: ReadonlyMap<string, { readonly kind: string }>,
): readonly string[] {
  const kinds: string[] = [];
  for (const row of rows) {
    if (row.type === 'tool_group') {
      for (const id of row.ids) {
        const kind = items.get(id)?.kind;
        if (kind) {
          kinds.push(kind === 'tool_call' ? 'tool' : kind);
        }
      }
    } else if (row.type === 'compaction') {
      kinds.push('compaction');
    } else if (row.type === 'assistant_text' && row.reasoningIds.length > 0) {
      kinds.push('reasoning');
    }
  }
  return kinds;
}

export const ConversationTurnPanel = observer(function ConversationTurnPanel({
  conversationId,
  turnId,
  preservePosition,
  onOpenConversation,
}: ConversationTurnPanelProps) {
  const t = useTranslator(conversationMessages);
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
  const retryTurn = usePersistCallback(() => {
    service.resend(conversationId, { turnId });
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
  const visibleRows = visibleTurnRows(turn.rows, conversation.messages);
  const firstWork = visibleRows.findIndex((row) => isWork(row, finalItemId));
  const open = expanded ?? !turn.workCollapsed;
  const lastVisibleRow = visibleRows.findLast((row) => open || !isWork(row, finalItemId));
  const duration = formatTurnDuration(turn.turn.startedAt, turn.turn.completedAt);
  const workLabel = duration ? t('workedFor', { duration }) : t('workProcess');
  const workSummary = summarizeTurnWork(collectWorkKinds(visibleRows, conversation.items));
  const workTimestamp = formatMessageTimestamp(turn.turn.completedAt ?? turn.turn.startedAt);
  const failureStatus =
    turn.turn.status === 'failed' || turn.turn.status === 'interrupted'
      ? turn.turn.status
      : undefined;

  return (
    <ConversationTurnBlock
      className="[&>[data-slot=conversation-message][data-variant=bubble]+*]:mt-5"
      label={t('conversationTurnRegion')}
      running={turn.showProcessing}
      streaming={
        lastVisibleRow?.type === 'assistant_text' &&
        conversation.items.get(lastVisibleRow.id)?.status === 'in_progress'
      }
      footer={showTurnFallbackFork(visibleRows, finalItemId) ? forkAction : undefined}
      failure={
        failureStatus
          ? {
              status: failureStatus,
              errorMessage: turn.errorMessage,
              retryLabel: failureStatus === 'interrupted' ? t('continueGenerating') : t('retry'),
              onRetry: summary?.archived ? undefined : retryTurn,
            }
          : undefined
      }
    >
      {visibleRows.map((row, index) => {
        const key = row.type === 'tool_group' ? row.ids[0] : row.id;
        const rowNode = (
          <ConversationTurnRow
            conversationId={conversationId}
            row={row}
            finalItemId={finalItemId}
            turnId={turnId}
            workOpen={open}
            forkAction={forkAction}
            onOpenConversation={onOpenConversation}
          />
        );
        const content =
          row === lastVisibleRow ? (
            <div ref={unread ? completionRef : undefined}>{rowNode}</div>
          ) : (
            rowNode
          );
        return (
          <Fragment key={key}>
            {index === firstWork && turn.workCollapsed && (
              <ConversationWorkToggle
                label={workLabel}
                summary={
                  <ConversationWorkSummary
                    conversationId={conversationId}
                    turnId={turnId}
                    fallback={workSummary}
                  />
                }
                timestamp={workTimestamp}
                icon={<Wrench aria-hidden="true" />}
                open={open}
                onOpenChange={changeExpanded}
              />
            )}
            {isWork(row, finalItemId) ? (
              <ConversationWorkDisclosure open={open}>{content}</ConversationWorkDisclosure>
            ) : (
              content
            )}
          </Fragment>
        );
      })}
    </ConversationTurnBlock>
  );
});
