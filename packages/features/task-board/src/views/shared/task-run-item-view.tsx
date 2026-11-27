import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  ConversationFileChangeEntry,
  ConversationNotice,
  countDiffLines,
} from '@batonai/ui/components';
import { CircleX, LoaderCircle, TaskCircleCheck } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import type { IItemModel } from '../../task-board/task-board.interface';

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

function formatToolSummary(item: IItemModel): string {
  const tool = item.data.tool || (item.kind === 'command' ? 'Bash' : item.kind);
  const arg = item.data.command || extractInputArg(item.data.input);
  return arg ? `${tool} ${arg}` : tool;
}

function getToolOutput(item: IItemModel): string | undefined {
  if (item.output.trim()) {
    return item.output.trim();
  }
  if (item.errorMessage?.trim()) {
    return item.errorMessage.trim();
  }
  return undefined;
}

export const TaskRunItemView = observer(function TaskRunItemView({ item }: TaskRunItemViewProps) {
  const [expanded, setExpanded] = useState(false);

  const handleToggle = usePersistCallback(() => {
    setExpanded((prev) => !prev);
  });

  if (item.kind === 'file_change') {
    const files = (item.data.changes ?? []).map((change) => ({
      path: change.path,
      stats: countDiffLines(change.diff),
    }));
    if (files.length === 0) {
      return null;
    }
    return <ConversationFileChangeEntry files={files} />;
  }

  if (item.kind === 'error') {
    const message = item.errorMessage || item.text || item.output;
    if (!message) {
      return null;
    }
    return <ConversationNotice text={message} />;
  }

  const isRunning = item.status === 'in_progress';
  const isFailed = item.status === 'failed';
  const summary = formatToolSummary(item);
  const output = getToolOutput(item);

  const statusIcon = isRunning ? (
    <LoaderCircle
      size={12}
      aria-hidden="true"
      className="shrink-0 animate-spin text-subtle-foreground"
    />
  ) : isFailed ? (
    <CircleX size={12} aria-hidden="true" className="shrink-0 text-destructive" />
  ) : (
    <TaskCircleCheck
      strokeWidth={1.9}
      size={12}
      aria-hidden="true"
      className="shrink-0 text-success-foreground"
    />
  );

  const summaryNode = (
    <span
      className={
        isRunning
          ? 'truncate font-mono text-micro font-normal text-foreground'
          : 'truncate font-mono text-micro font-normal text-subtle-foreground'
      }
    >
      {summary}
    </span>
  );

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {output ? (
        <div className="grid min-w-0">
          <Button
            size="inline-compact"
            variant="ghost"
            aria-expanded={expanded}
            onClick={handleToggle}
          >
            <span className="flex w-full min-w-0 items-center gap-1 text-left">
              {statusIcon}
              {summaryNode}
            </span>
          </Button>
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-1">
          {statusIcon}
          {summaryNode}
        </div>
      )}
      {expanded && output && (
        <pre className="ml-5 overflow-x-auto rounded-md ring-shadow bg-sidebar p-2 font-mono text-micro text-muted-foreground">
          {output}
        </pre>
      )}
    </div>
  );
});
