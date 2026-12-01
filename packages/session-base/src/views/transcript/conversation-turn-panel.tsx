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
import { Fragment, useId, useState } from 'react';
import { ISessionBaseService, type TurnRow } from '../../session-base/session-base.interface';
import { formatTurnDuration } from '../conversation-presentation';
import type { TurnWorkDisclosure } from '../conversation-view-state';
import { conversationMessages } from '../i18n';
import { ConversationTurnRow } from './conversation-turn-row';
import { ConversationWorkSummary } from './conversation-work-summary';

interface ConversationTurnPanelProps {
  readonly readOnly?: boolean;
  readonly sessionKey: string;
  readonly turnId: string;
  readonly preservePosition: ConversationViewportHandle['preservePosition'];
  readonly workDisclosures: Map<string, TurnWorkDisclosure>;
  readonly onOpenConversation?: (id: string) => void;
  readonly onOpenDelegation?: (taskId: string) => void;
}

function isWork(row: TurnRow, visibleReplyId: string | undefined): boolean {
  return row.type === 'tool_group' || (row.type === 'assistant_text' && row.id !== visibleReplyId);
}

function turnRowKey(row: TurnRow) {
  return row.type === 'tool_group' ? row.ids[0] : row.id;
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
  return !finalItemId && (!rows.length || rows.some((row) => row.type !== 'compaction'));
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
  const workId = useId();
  const [disclosure, setDisclosure] = useState(() => workDisclosures.get(turnId));
  const changeExpanded = usePersistCallback((next: boolean, trigger: HTMLButtonElement) => {
    preservePosition(true, trigger);
    const updated = { ...disclosure, open: next };
    workDisclosures.set(turnId, updated);
    setDisclosure(updated);
  });
  const changeEntry = usePersistCallback((id: string, open: boolean) => {
    const entries = new Map(disclosure?.entries);
    entries.set(id, open);
    const updated = { ...disclosure, entries };
    workDisclosures.set(turnId, updated);
    setDisclosure(updated);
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
  const lastRow = visibleRows.at(-1);
  const liveReplyId =
    turn.turn.status === 'running' &&
    lastRow?.type === 'assistant_text' &&
    conversation.items.get(lastRow.id)?.kind === 'assistant_text'
      ? lastRow.id
      : undefined;
  const visibleReplyId = finalItemId ?? liveReplyId;
  const firstWork = visibleRows.findIndex((row) => isWork(row, visibleReplyId));
  const open =
    disclosure?.open ??
    (!turn.workCollapsed || Array.from(disclosure?.entries?.values() ?? []).includes(true));
  const lastVisibleRow = visibleRows.findLast((row) => open || !isWork(row, visibleReplyId));
  const duration = formatTurnDuration(turn.turn.startedAt, turn.turn.completedAt);
  const workLabel = duration ? t('workedFor', { duration }) : t('workProcess');
  const failureStatus =
    turn.turn.status === 'failed' || turn.turn.status === 'interrupted'
      ? turn.turn.status
      : undefined;
  const workControls = visibleRows
    .filter((row) => isWork(row, visibleReplyId))
    .map((row) => `${workId}-${turnRowKey(row)}`)
    .join(' ');
  const workToggle = (
    <ConversationWorkToggle
      label={workLabel}
      anchorId={turnId}
      controls={workControls}
      icon={<Wrench />}
      summary={<ConversationWorkSummary sessionKey={sessionKey} turnId={turnId} />}
      open={open}
      onOpenChange={changeExpanded}
    />
  );

  return (
    <ConversationTurnBlock
      className="[&>[data-slot=conversation-message][data-variant=bubble]+*]:mt-5"
      label={t('conversationTurnRegion')}
      running={turn.showProcessing}
      streaming={
        liveReplyId !== undefined && conversation.items.get(liveReplyId)?.status === 'in_progress'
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
        const key = turnRowKey(row);
        const rowNode = (
          <ConversationTurnRow
            sessionKey={sessionKey}
            readOnly={readOnly}
            row={row}
            finalItemId={finalItemId}
            turnId={turnId}
            entryDisclosures={disclosure?.entries}
            onEntryDisclosureChange={changeEntry}
            forkAction={forkAction}
            onOpenConversation={onOpenConversation}
            onOpenDelegation={onOpenDelegation}
          />
        );
        const trackCompletion = row === lastVisibleRow && TurnEnd;
        return (
          <Fragment key={key}>
            {index === firstWork && workToggle}
            {row.type === 'assistant_text' || row.type === 'tool_group' ? (
              <ConversationWorkDisclosure
                id={`${workId}-${key}`}
                open={open || !isWork(row, visibleReplyId)}
              >
                <div className="relative">
                  {rowNode}
                  {trackCompletion && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 [&>*]:size-full"
                    >
                      <TurnEnd sessionKey={sessionKey} turnId={turnId} />
                    </div>
                  )}
                </div>
              </ConversationWorkDisclosure>
            ) : trackCompletion ? (
              <TurnEnd sessionKey={sessionKey} turnId={turnId}>
                {rowNode}
              </TurnEnd>
            ) : (
              rowNode
            )}
          </Fragment>
        );
      })}
    </ConversationTurnBlock>
  );
});
