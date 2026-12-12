import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, X } from '../../icons';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';
import { formatDayAwareTime, formatFullTimestamp } from '../message/message-time';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import { LiveElapsedText } from './live-elapsed-text';
import { type ParsedTodoItem, parseTodoWriteInput } from './todo-write-parser';
import { classifyWorkItem, getToolCategoryIcon } from './tool-classification';
import { WorkItemDetail } from './work-item-detail';
import type { WorkItemErrorView, WorkItemFileChange, WorkItemView } from './work-item-types';

export type { WorkItemErrorView, WorkItemFileChange, WorkItemView };

export interface WorkItemRowProps {
  readonly item: WorkItemView;
  readonly highlighted?: boolean;
  readonly defaultExpanded?: boolean;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onLoadChangeDiff?: (itemId: string, changeIndex: number) => void;
  readonly onOpenDiff?: (path: string) => void;
  readonly loadFullDiffLabel?: string;
  readonly openDiffLabel?: string;
}

function renderItemIcon(item: WorkItemView) {
  if (item.status === 'in_progress') {
    return <Spinner className="size-3.5 text-info" />;
  }
  const Icon = getToolCategoryIcon(classifyWorkItem(item));
  return (
    <Icon
      className={cn(
        'size-3.5',
        item.status === 'failed' ? 'text-tool-error-icon/40' : 'text-icon-muted',
      )}
      aria-hidden
    />
  );
}

function hasWorkItemDetail(item: WorkItemView, todos?: readonly ParsedTodoItem[]): boolean {
  return Boolean(
    item.text ||
      item.command ||
      item.output ||
      item.changes?.length ||
      item.imageUrl ||
      todos ||
      item.input !== undefined ||
      item.result !== undefined ||
      item.error,
  );
}

function resolveDisplayTitle(item: WorkItemView, todos?: readonly ParsedTodoItem[]): string {
  if (todos) {
    return todos.find((todo) => todo.status === 'in_progress')?.activeForm || item.title;
  }
  if (item.server && !item.title.includes(item.server)) {
    return `${item.server} · ${item.title}`;
  }
  return item.title;
}

function renderStatusTail(item: WorkItemView) {
  if (item.exitCode !== undefined) {
    return (
      <span
        className={cn(
          'shrink-0 font-mono text-2xs tabular-nums',
          item.exitCode === 0 ? 'text-muted-foreground' : 'text-error-foreground',
        )}
      >
        {`exit ${item.exitCode}`}
      </span>
    );
  }
  if (item.status === 'failed') {
    return <X className="size-3 shrink-0 text-tool-error-icon" aria-hidden />;
  }
  return null;
}

function renderTimestamp(createdAt?: string, startedAt?: string) {
  const ts = createdAt ?? startedAt;
  const shortTime = formatDayAwareTime(ts);
  if (!shortTime) {
    return null;
  }
  return (
    <SharedTooltipTrigger label={formatFullTimestamp(ts) ?? shortTime} side="top">
      <span className="shrink-0 text-2xs tabular-nums text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100">
        {shortTime}
      </span>
    </SharedTooltipTrigger>
  );
}

function renderTodoProgress(todos?: readonly ParsedTodoItem[]) {
  if (!todos) {
    return null;
  }
  const doneCount = todos.filter((todo) => todo.status === 'completed').length;
  return (
    <span className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground">
      {`${doneCount}/${todos.length}`}
    </span>
  );
}

export const WorkItemRow = memo(function WorkItemRow({
  item,
  highlighted = false,
  defaultExpanded,
  onPreviewImage,
  onLoadChangeDiff,
  onOpenDiff,
  loadFullDiffLabel,
  openDiffLabel,
}: WorkItemRowProps) {
  const todos = item.tool === 'TodoWrite' ? parseTodoWriteInput(item.input) : undefined;
  const [expanded, setExpanded] = useState(
    defaultExpanded ?? (item.status === 'in_progress' || item.kind === 'image' || Boolean(todos)),
  );
  const toggleExpanded = usePersistCallback(() => setExpanded((prev) => !prev));
  const handlePreview = usePersistCallback(() => {
    if (item.imageUrl && onPreviewImage) {
      onPreviewImage(item.imageUrl, item.title);
    }
  });
  const handleLoadDiff = usePersistCallback((changeIndex: number) => {
    onLoadChangeDiff?.(item.id, changeIndex);
  });

  const hasDetail = hasWorkItemDetail(item, todos);
  const isRunning = item.status === 'in_progress';

  return (
    <div
      data-slot="work-item-row"
      className={cn('min-w-0', highlighted && 'rounded-md bg-accent/40 ring-1 ring-ring')}
    >
      <button
        type="button"
        disabled={!hasDetail}
        aria-expanded={hasDetail ? expanded : undefined}
        onClick={hasDetail ? toggleExpanded : undefined}
        className={cn(
          'group/row flex min-h-6 w-full items-center gap-1.5 rounded-md px-0.5 py-0.5 text-left text-sm leading-relaxed select-none transition-colors',
          hasDetail && 'cursor-pointer hover:bg-accent/40',
        )}
      >
        <span className="flex size-6 shrink-0 items-center justify-center">
          {renderItemIcon(item)}
        </span>
        <span
          ref={isRunning ? observeVisibleAnimation : undefined}
          className={cn(
            'min-w-0 flex-1 truncate text-secondary-label',
            hasDetail && 'group-hover/row:text-foreground',
            isRunning && 'live-tool-shine',
          )}
        >
          {resolveDisplayTitle(item, todos)}
        </span>
        {renderTodoProgress(todos)}
        {renderStatusTail(item)}
        <LiveElapsedText
          startedAt={item.startedAt}
          running={isRunning}
          durationMs={item.durationMs ?? item.elapsedMs}
        />
        {renderTimestamp(item.createdAt, item.startedAt)}
        {hasDetail ? (
          <ChevronRight
            aria-hidden
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground/60 transition-transform',
              expanded && 'rotate-90',
            )}
          />
        ) : null}
      </button>
      {expanded && hasDetail ? (
        <WorkItemDetail
          item={item}
          todos={todos}
          onPreview={handlePreview}
          onLoadChangeDiff={onLoadChangeDiff ? handleLoadDiff : undefined}
          onOpenDiff={onOpenDiff}
          loadFullDiffLabel={loadFullDiffLabel}
          openDiffLabel={openDiffLabel}
        />
      ) : null}
    </div>
  );
});
