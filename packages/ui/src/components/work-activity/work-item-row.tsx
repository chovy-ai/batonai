import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  Brain,
  ChevronRight,
  CircleAlert,
  FileDiff,
  Image as ImageIcon,
  Terminal,
  Wrench,
} from '../../icons';
import { cn } from '../../lib/cn';
import { Spinner } from '../spinner/spinner';
import { parseTodoWriteInput } from './todo-write-parser';
import { WorkItemDetail } from './work-item-detail';

export interface WorkItemFileChange {
  readonly path: string;
  readonly kind: 'add' | 'delete' | 'update' | 'move';
  readonly diff?: string;
}

export interface WorkItemView {
  readonly id: string;
  readonly kind:
    | 'reasoning'
    | 'command'
    | 'file_change'
    | 'tool_call'
    | 'image'
    | 'background_task';
  readonly status: 'in_progress' | 'completed' | 'failed' | 'declined' | 'cancelled';
  readonly title: string;
  readonly text?: string;
  readonly command?: string;
  readonly output?: string;
  readonly exitCode?: number;
  readonly tool?: string;
  readonly input?: unknown;
  readonly changes?: readonly WorkItemFileChange[];
  readonly imageUrl?: string;
}

export interface WorkItemRowProps {
  readonly item: WorkItemView;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
}

function renderItemIcon(item: WorkItemView) {
  if (item.status === 'in_progress') {
    return <Spinner className="size-3.5 text-info" />;
  }
  if (item.status === 'failed') {
    return <CircleAlert className="size-3.5 text-tool-error-icon" aria-hidden />;
  }
  switch (item.kind) {
    case 'reasoning':
      return <Brain className="size-3.5 text-icon-muted" aria-hidden />;
    case 'command':
      return <Terminal className="size-3.5 text-icon-muted" aria-hidden />;
    case 'file_change':
      return <FileDiff className="size-3.5 text-icon-muted" aria-hidden />;
    case 'image':
      return <ImageIcon className="size-3.5 text-icon-muted" aria-hidden />;
    default:
      return <Wrench className="size-3.5 text-icon-muted" aria-hidden />;
  }
}

export const WorkItemRow = memo(function WorkItemRow({ item, onPreviewImage }: WorkItemRowProps) {
  const [expanded, setExpanded] = useState(
    item.status === 'in_progress' || item.kind === 'image' || item.tool === 'TodoWrite',
  );
  const toggleExpanded = usePersistCallback(() => setExpanded((prev) => !prev));
  const handlePreview = usePersistCallback(() => {
    if (item.imageUrl && onPreviewImage) {
      onPreviewImage(item.imageUrl, item.title);
    }
  });

  const todos = item.tool === 'TodoWrite' ? parseTodoWriteInput(item.input) : undefined;
  const hasDetail = Boolean(
    item.text || item.command || item.output || item.changes?.length || item.imageUrl || todos,
  );
  const isRunning = item.status === 'in_progress';

  return (
    <div data-slot="work-item-row" className="min-w-0">
      <button
        type="button"
        disabled={!hasDetail}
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
          className={cn(
            'min-w-0 flex-1 truncate text-secondary-label',
            hasDetail && 'group-hover/row:text-foreground',
            isRunning && 'live-tool-shine',
          )}
        >
          {item.title}
        </span>
        {item.exitCode !== undefined ? (
          <span
            className={cn(
              'shrink-0 font-mono text-2xs tabular-nums',
              item.exitCode === 0 ? 'text-muted-foreground' : 'text-error-foreground',
            )}
          >
            {`exit ${item.exitCode}`}
          </span>
        ) : null}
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
        <WorkItemDetail item={item} todos={todos} onPreview={handlePreview} />
      ) : null}
    </div>
  );
});
