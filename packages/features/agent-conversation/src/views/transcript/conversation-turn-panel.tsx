import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, ConversationWorkToggle, RunStatus } from '@batonai/ui/components';
import { RotateCcw, Wrench } from '@batonai/ui/icons';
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

function TurnFailureFooter({
  status,
  errorMessage,
  archived,
  onRetry,
}: {
  readonly status: 'failed' | 'interrupted';
  readonly errorMessage?: string;
  readonly archived?: boolean;
  readonly onRetry: () => void;
}) {
  const t = useTranslator(conversationMessages);
  return (
    <div className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
      <RunStatus status={status} />
      {errorMessage && <span className="min-w-0 wrap-anywhere">{errorMessage}</span>}
      {!archived && (
        <Button size="xs" variant="ghost" onClick={onRetry}>
          <RotateCcw size={12} aria-hidden="true" />
          {status === 'interrupted' ? t('continueGenerating') : t('retry')}
        </Button>
      )}
    </div>
  );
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
  const firstWork = turn.rows.findIndex((row) => isWork(row, finalItemId));
  const open = expanded ?? !turn.workCollapsed;
  const lastVisibleRow = turn.rows.findLast((row) => open || !isWork(row, finalItemId));
  const duration = formatTurnDuration(turn.turn.startedAt, turn.turn.completedAt);
  const workLabel = duration ? t('workedFor', { duration }) : t('workProcess');
  const workSummary = summarizeTurnWork(collectWorkKinds(turn.rows, conversation.items));
  const workTimestamp = formatMessageTimestamp(turn.turn.completedAt ?? turn.turn.startedAt);
  const failureStatus =
    turn.turn.status === 'failed' || turn.turn.status === 'interrupted'
      ? turn.turn.status
      : undefined;

  return (
    <section className="grid min-w-0 gap-3" aria-label={t('conversationTurnRegion')}>
      {turn.rows.map((row, index) => {
        const key = row.type === 'tool_group' ? row.ids[0] : row.id;
        const visible = open || !isWork(row, finalItemId);
        const rowNode = visible ? (
          <ConversationTurnRow
            conversationId={conversationId}
            row={row}
            finalItemId={finalItemId}
            completedAt={turn.turn.completedAt}
            workOpen={open}
            forkAction={forkAction}
            onOpenConversation={onOpenConversation}
          />
        ) : null;
        return (
          <Fragment key={key}>
            {index === firstWork && turn.workCollapsed && (
              <ConversationWorkToggle
                label={workLabel}
                summary={workSummary}
                timestamp={workTimestamp}
                icon={<Wrench aria-hidden="true" />}
                open={open}
                onOpenChange={changeExpanded}
              />
            )}
            {rowNode &&
              (row === lastVisibleRow ? (
                <div ref={unread ? completionRef : undefined}>{rowNode}</div>
              ) : (
                rowNode
              ))}
          </Fragment>
        );
      })}
      {turn.showProcessing && (
        <div role="status">
          <RunStatus status="running" />
        </div>
      )}
      {!finalItemId && forkAction}
      {failureStatus && (
        <TurnFailureFooter
          status={failureStatus}
          errorMessage={turn.errorMessage}
          archived={summary?.archived}
          onRetry={retryTurn}
        />
      )}
    </section>
  );
});
