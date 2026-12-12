import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, X } from '../../icons';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';
import { formatDayAwareTime, formatFullTimestamp } from '../message/message-time';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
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
  const Icon = getToolCategoryIcon(classifyWorkItem(item));
  return (
    <Icon
      className={cn(
        'size-4',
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
  if (item.exitCode !== undefined && item.exitCode !== 0) {
    return (
      <span className="shrink-0 font-mono text-2xs tabular-nums text-error-foreground">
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
      <span className="pointer-events-none absolute shrink-0 whitespace-nowrap text-2xs tabular-nums text-muted-foreground opacity-0 transition-opacity group-hover/row:pointer-events-auto group-hover/row:static group-hover/row:opacity-100 group-focus-within/row:pointer-events-auto group-focus-within/row:static group-focus-within/row:opacity-100">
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
    defaultExpanded ?? (item.kind === 'image' || Boolean(todos)),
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
  const isExpanded = expanded || highlighted;

  return (
    <div
      data-slot="work-item-row"
      className={cn('min-w-0', highlighted && 'rounded-md bg-accent/40 ring-1 ring-ring')}
    >
      <button
        type="button"
        disabled={!hasDetail}
        aria-expanded={hasDetail ? isExpanded : undefined}
        onClick={hasDetail ? toggleExpanded : undefined}
        className={cn(
          'group/row flex min-h-6 w-full items-center gap-1.5 rounded-md px-0.5 py-0.5 text-left text-sm leading-relaxed select-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70',
          hasDetail && 'cursor-pointer',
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
          <span
            aria-hidden
            className={cn(
              'flex size-4 shrink-0 items-center justify-center',
              !isExpanded &&
                'opacity-0 transition-opacity pointer-coarse:opacity-100 group-hover/row:opacity-100 group-focus-within/row:opacity-100',
            )}
          >
            <ChevronRight
              className={cn(
                'size-3 shrink-0 text-icon-muted opacity-70 transition-transform duration-200',
                isExpanded && 'rotate-90',
              )}
            />
          </span>
        ) : null}
      </button>
      {isExpanded && hasDetail ? (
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
