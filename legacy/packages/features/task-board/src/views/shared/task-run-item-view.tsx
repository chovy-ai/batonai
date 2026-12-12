import { useTranslator } from '@batonai/ui';
import {
  AttentionDot,
  ConversationFileChangeEntry,
  ConversationNotice,
  ConversationToolDetails,
  countDiffLines,
  DurationText,
} from '@batonai/ui/components';
import { FileText } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { IItemModel } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export interface TaskRunItemViewProps {
  readonly item: IItemModel;
}

function extractInputArg(input: unknown): string | undefined {
  if (typeof input === 'string') {
    return input.trim() || undefined;
  }
  if (input && typeof input === 'object') {
    const record = input as Record<string, unknown>;
    for (const key of ['file_path', 'path', 'command', 'pattern', 'query']) {
      const value = record[key];
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }
  }
  return undefined;
}

function renderSummary(running: boolean, elapsed: number | undefined, label: string) {
  const hasDuration = elapsed !== undefined && Number.isFinite(elapsed) && elapsed >= 0;
  if (!running && !hasDuration) {
    return undefined;
  }
  return (
    <span className={running ? 'text-info-foreground' : undefined}>
      {running && label}
      {running && hasDuration && ' · '}
      {hasDuration && <DurationText ms={elapsed} />}
    </span>
  );
}

export const TaskRunItemView = observer(function TaskRunItemView({ item }: TaskRunItemViewProps) {
  const t = useTranslator(taskBoardMessages);
  if (item.kind === 'file_change') {
    const files = (item.data.changes ?? []).map((change) => ({
      path: change.path,
      stats: countDiffLines(change.diff),
      diff: change.diff,
    }));
    return <ConversationFileChangeEntry files={files} />;
  }
  if (item.kind === 'error') {
    const message = item.errorMessage || item.text || item.output;
    return message ? <ConversationNotice text={message} /> : null;
  }
  const command = item.data.command;
  const argument = extractInputArg(item.data.input);
  const elapsed = item.data.durationMs ?? item.data.elapsedMs;
  const running = item.status === 'in_progress';
  return (
    <ConversationToolDetails
      title={item.data.tool || (item.kind === 'command' ? 'Bash' : item.kind)}
      detail={command || !argument ? undefined : <span className="font-mono">{argument}</span>}
      monospaceTitle={Boolean(command)}
      icon={
        command ? (
          running ? (
            <span className="flex size-3.5 items-center justify-center">
              <AttentionDot size="task" tone="accent" pulse />
            </span>
          ) : undefined
        ) : (
          <FileText size={14} strokeWidth={1.8} aria-hidden="true" />
        )
      }
      command={command}
      output={item.output || item.errorMessage}
      status={item.status}
      exitCode={item.data.exitCode}
      summary={renderSummary(running, elapsed, t('executionRunning'))}
    />
  );
});
