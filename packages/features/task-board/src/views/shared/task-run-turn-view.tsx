import { useTranslator } from '@batonai/ui';
import {
  ConversationCompactionDivider,
  ConversationMarkdown,
  ConversationNotice,
  ConversationToolDetails,
  ConversationWorkTimeline,
  DurationText,
  Spinner,
} from '@batonai/ui/components';
import { Sparkle } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import type {
  IIssueTaskRunModel,
  ITurnModel,
  TurnRow,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { TaskRunItemView } from './task-run-item-view';

export interface TaskRunTurnViewProps {
  readonly variant?: 'peek' | 'detail';
  readonly run: IIssueTaskRunModel;
  readonly turnModel: ITurnModel;
}

interface PartitionedTurn {
  readonly reasoningIds: string[];
  readonly toolItemIds: string[];
  readonly mainRows: TurnRow[];
}

function collectToolGroupIds(
  run: IIssueTaskRunModel,
  ids: readonly string[],
  target: string[],
): void {
  for (const id of ids) {
    if (run.items.has(id)) {
      target.push(id);
    }
  }
}

function collectAssistantTextRow(
  run: IIssueTaskRunModel,
  row: Extract<TurnRow, { type: 'assistant_text' }>,
  reasoningIds: string[],
  mainRows: TurnRow[],
): void {
  const item = run.items.get(row.id);
  if (item?.kind === 'reasoning') {
    if (item.text.trim()) {
      reasoningIds.push(row.id);
    }
    return;
  }
  for (const rId of row.reasoningIds) {
    if (run.items.get(rId)?.text.trim()) {
      reasoningIds.push(rId);
    }
  }
  mainRows.push(row);
}

function partitionTurn(run: IIssueTaskRunModel, rows: readonly TurnRow[]): PartitionedTurn {
  const reasoningIds: string[] = [];
  const toolItemIds: string[] = [];
  const mainRows: TurnRow[] = [];

  for (const row of rows) {
    switch (row.type) {
      case 'tool_group':
        collectToolGroupIds(run, row.ids, toolItemIds);
        break;
      case 'delegation':
        if (run.items.has(row.id)) {
          toolItemIds.push(row.id);
        }
        break;
      case 'assistant_text':
        collectAssistantTextRow(run, row, reasoningIds, mainRows);
        break;
      case 'compaction':
      case 'user_message':
        mainRows.push(row);
        break;
      default:
        break;
    }
  }

  return { reasoningIds, toolItemIds, mainRows };
}
export const TaskRunTurnView = observer(function TaskRunTurnView({
  run,
  turnModel,
  variant = 'detail',
}: TaskRunTurnViewProps) {
  const t = useTranslator(taskBoardMessages);
  const [reasoningOpen, setReasoningOpen] = useState(false);

  const { reasoningIds, toolItemIds, mainRows } = partitionTurn(run, turnModel.rows);
  const reasoningTexts = reasoningIds
    .map((id) => run.items.get(id)?.text.trim())
    .filter((text): text is string => Boolean(text));
  const reasoningSummary = reasoningTexts[0];
  const reasoningItem = reasoningIds[0] ? run.items.get(reasoningIds[0]) : undefined;
  const reasoningDuration = reasoningItem?.data.durationMs ?? reasoningItem?.data.elapsedMs;

  const textBlocks: { key: string; text: string; running: boolean }[] = [];
  for (const row of mainRows) {
    if (row.type === 'assistant_text') {
      const item = run.items.get(row.id);
      if (item?.text.trim()) {
        textBlocks.push({
          key: row.id,
          text: item.text,
          running: item.status === 'in_progress',
        });
      }
    }
  }

  return (
    <div
      id={`task-turn-${turnModel.turn.turnId}`}
      className="motion-safe:animate-reply flex flex-col gap-2.5"
    >
      <ConversationWorkTimeline density="task" className="ms-px">
        {reasoningSummary && (
          <ConversationToolDetails
            title={t(
              reasoningItem?.status === 'in_progress' ? 'executionThinking' : 'executionThought',
            )}
            detail={reasoningSummary}
            summary={
              reasoningDuration === undefined ? undefined : <DurationText ms={reasoningDuration} />
            }
            status={reasoningItem?.status}
            icon={<Sparkle size={14} strokeWidth={1.8} aria-hidden="true" />}
            appearance="reasoning"
            output={reasoningTexts.join('\n\n')}
            open={reasoningOpen}
            onOpenChange={setReasoningOpen}
          />
        )}
        {toolItemIds.map((id) => {
          const item = run.items.get(id);
          return item ? (
            <div key={id} id={`task-item-${id}`}>
              <TaskRunItemView item={item} />
            </div>
          ) : null;
        })}
      </ConversationWorkTimeline>

      {textBlocks.map((block) => (
        <div
          key={block.key}
          id={`task-item-${block.key}`}
          className="text-caption leading-5 text-foreground"
        >
          <ConversationMarkdown
            text={block.text}
            appearance="compact"
            className={
              variant === 'peek'
                ? 'space-y-0 text-task-body leading-4.5'
                : 'space-y-0.5 text-task-body leading-4.5'
            }
          />
        </div>
      ))}

      {variant === 'peek' &&
        turnModel.turn.status === 'running' &&
        (turnModel.showProcessing || textBlocks.some((block) => block.running)) && (
          <div
            role="status"
            className="flex items-center gap-1.5 text-task-property text-muted-foreground"
          >
            <span className="flex text-info-foreground">
              <Spinner size="inline" />
            </span>
            {t('executionGenerating')}
          </div>
        )}

      {mainRows.map((row) =>
        row.type === 'compaction' ? <ConversationCompactionDivider key={`comp:${row.id}`} /> : null,
      )}

      {(turnModel.turn.status === 'failed' || turnModel.turn.status === 'interrupted') && (
        <ConversationNotice text={turnModel.errorMessage || t('executionFailed')} />
      )}
    </div>
  );
});
