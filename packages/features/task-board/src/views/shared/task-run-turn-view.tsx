import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationCompactionDivider,
  ConversationMarkdown,
  ConversationNotice,
  Separator,
} from '@batonai/ui/components';
import { ChevronDown, ChevronRight } from '@batonai/ui/icons';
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

  const handleToggleReasoning = usePersistCallback(() => {
    setReasoningOpen((prev) => !prev);
  });

  const { reasoningIds, toolItemIds, mainRows } = partitionTurn(run, turnModel.rows);
  const reasoningTexts = reasoningIds
    .map((id) => run.items.get(id)?.text.trim())
    .filter((text): text is string => Boolean(text));
  const reasoningSummary = reasoningTexts[0];

  const textBlocks: { key: string; text: string }[] = [];
  for (const row of mainRows) {
    if (row.type === 'assistant_text') {
      const item = run.items.get(row.id);
      if (item?.text.trim()) {
        textBlocks.push({ key: `item:${row.id}`, text: item.text });
      }
    }
  }

  const hasWork = reasoningTexts.length > 0 || toolItemIds.length > 0;
  const hasOutput = textBlocks.length > 0;

  return (
    <div className="flex flex-col gap-2.75">
      {reasoningSummary && (
        <div className="flex flex-col gap-1.5">
          <div className="grid min-w-0">
            <Button
              size="inline-compact"
              variant="subtle"
              aria-expanded={reasoningOpen}
              onClick={handleToggleReasoning}
            >
              <span className="flex w-full min-w-0 items-center gap-1 text-left font-normal">
                {reasoningOpen ? (
                  <ChevronDown size={12} aria-hidden="true" className="shrink-0" />
                ) : (
                  <ChevronRight size={12} aria-hidden="true" className="shrink-0" />
                )}
                <span className="truncate text-micro">{reasoningSummary}</span>
              </span>
            </Button>
          </div>
          {reasoningOpen && reasoningTexts.length > 1 && (
            <div className="pl-5 text-caption whitespace-pre-wrap text-muted-foreground">
              {reasoningTexts.slice(1).join('\n\n')}
            </div>
          )}
        </div>
      )}

      {toolItemIds.length > 0 && (
        <div className="flex flex-col gap-2.5">
          {toolItemIds.map((id) => {
            const item = run.items.get(id);
            return item ? <TaskRunItemView key={id} item={item} /> : null;
          })}
        </div>
      )}

      {hasWork && hasOutput && (
        <div className={variant === 'peek' ? 'translate-y-0.75 pt-0.5' : 'translate-y-0.75'}>
          <Separator tone="subtle" />
        </div>
      )}

      {textBlocks.map((block) => (
        <div key={block.key} className="text-caption leading-5 text-foreground">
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

      {mainRows.map((row) =>
        row.type === 'compaction' ? <ConversationCompactionDivider key={`comp:${row.id}`} /> : null,
      )}

      {(turnModel.turn.status === 'failed' || turnModel.turn.status === 'interrupted') && (
        <ConversationNotice text={turnModel.errorMessage || t('executionFailed')} />
      )}
    </div>
  );
});
