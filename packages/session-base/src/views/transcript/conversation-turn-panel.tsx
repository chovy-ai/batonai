import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationTurnBlock,
  type ConversationViewportHandle,
  ConversationWorkDisclosure,
  ConversationWorkToggle,
} from '@batonai/ui/components';
import { Wrench } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { Fragment, useState } from 'react';
import { ISessionBaseService, type TurnRow } from '../../session-base/session-base.interface';
import {
  formatMessageTimestamp,
  formatTurnDuration,
  summarizeTurnWork,
} from '../conversation-presentation';
import { conversationMessages } from '../i18n';
import { ConversationTurnRow } from './conversation-turn-row';
import { ConversationWorkSummary } from './conversation-work-summary';

interface ConversationTurnPanelProps {
  readonly readOnly?: boolean;
  readonly sessionKey: string;
  readonly turnId: string;
  readonly preservePosition: ConversationViewportHandle['preservePosition'];
  readonly workDisclosures: Map<string, boolean>;
  readonly onOpenConversation?: (id: string) => void;
  readonly onOpenDelegation?: (taskId: string) => void;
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
  sessionKey,
  readOnly,
  turnId,
  preservePosition,
  workDisclosures,
  onOpenConversation,
  onOpenDelegation,
}: ConversationTurnPanelProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const conversation = service.session(sessionKey);
  const turn = conversation?.turns.get(turnId);
  const { turnActions: TurnActions, turnEnd: TurnEnd } = service.slots(sessionKey);
  const [expanded, setExpanded] = useState(() => workDisclosures.get(turnId));
  const changeExpanded = usePersistCallback((next: boolean, trigger: HTMLButtonElement) => {
    preservePosition(true, trigger);
    workDisclosures.set(turnId, next);
    setExpanded(next);
  });
  const retryTurn = usePersistCallback(() => {
    service.resend(sessionKey, { turnId });
  });
  if (!conversation || !turn) {
    return null;
  }
  const finalItemId = turn.finalItemId;
  const forkAction = TurnActions ? (
    <TurnActions
      sessionKey={sessionKey}
      turnId={turnId}
      onOpenConversation={onOpenConversation}
      onOpenDelegation={onOpenDelegation}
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
              onRetry: conversation.capabilities.send && !readOnly ? retryTurn : undefined,
            }
          : undefined
      }
    >
      {visibleRows.map((row, index) => {
        const key = row.type === 'tool_group' ? row.ids[0] : row.id;
        const rowNode = (
          <ConversationTurnRow
            sessionKey={sessionKey}
            row={row}
            finalItemId={finalItemId}
            turnId={turnId}
            workOpen={open}
            forkAction={forkAction}
            onOpenConversation={onOpenConversation}
            onOpenDelegation={onOpenDelegation}
          />
        );
        const content =
          row === lastVisibleRow && TurnEnd ? (
            <TurnEnd sessionKey={sessionKey} turnId={turnId}>
              {rowNode}
            </TurnEnd>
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
                    sessionKey={sessionKey}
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
