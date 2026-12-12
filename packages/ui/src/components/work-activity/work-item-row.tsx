import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleAlert,
  FileDiff,
  Image as ImageIcon,
  ListTodo,
  Terminal,
  Wrench,
} from '../../icons';
import { Badge } from '../badge/badge';
import { Image } from '../image/image';
import { Spinner } from '../spinner/spinner';
import { type ParsedTodoItem, parseTodoWriteInput } from './todo-write-parser';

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
    return <Spinner className="size-3.5 shrink-0 text-primary" />;
  }
  if (item.status === 'failed') {
    return <CircleAlert className="size-3.5 shrink-0 text-destructive" aria-hidden />;
  }
  switch (item.kind) {
    case 'reasoning':
      return <Brain className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
    case 'command':
      return <Terminal className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
    case 'file_change':
      return <FileDiff className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
    case 'image':
      return <ImageIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
    default:
      return <Wrench className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;
  }
}

function renderTodoChecklist(todos: readonly ParsedTodoItem[]) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1 text-2xs font-medium text-muted-foreground">
        <ListTodo className="size-3" aria-hidden />
        <span>TodoWrite</span>
      </div>
      {todos.map((todo) => (
        <div key={todo.content} className="flex items-center gap-1.5 text-xs">
          {todo.status === 'completed' ? (
            <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-hidden />
          ) : todo.status === 'in_progress' ? (
            <Spinner className="size-3 shrink-0 text-primary" />
          ) : (
            <Circle className="size-3 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <span className={todo.status === 'completed' ? 'text-muted-foreground line-through' : ''}>
            {todo.content}
          </span>
        </div>
      ))}
    </div>
  );
}

function renderFileChanges(changes: readonly WorkItemFileChange[]) {
  return (
    <div className="flex flex-col gap-1.5">
      {changes.map((change) => (
        <div
          key={`${change.kind}:${change.path}`}
          className="rounded-md border border-border/70 p-2"
        >
          <div className="flex items-center gap-1.5 font-mono text-2xs">
            <Badge variant="outline" size="sm">
              {change.kind}
            </Badge>
            <span className="truncate">{change.path}</span>
          </div>
          {change.diff ? (
            <pre className="mt-1.5 max-h-48 overflow-auto font-mono text-2xs text-muted-foreground">
              <code>{change.diff}</code>
            </pre>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function renderDetailBody(
  item: WorkItemView,
  todos: readonly ParsedTodoItem[] | undefined,
  onPreview: () => void,
) {
  return (
    <div className="flex flex-col gap-2 border-t border-border/60 px-2.5 py-2 text-xs">
      {todos ? renderTodoChecklist(todos) : null}
      {item.command ? (
        <pre className="overflow-x-auto rounded-md bg-muted/60 px-2 py-1.5 font-mono text-2xs text-foreground">
          <code>{item.command}</code>
        </pre>
      ) : null}
      {item.output ? (
        <pre className="max-h-56 overflow-auto rounded-md bg-muted/40 px-2 py-1.5 font-mono text-2xs text-muted-foreground">
          <code>{item.output}</code>
        </pre>
      ) : null}
      {item.text ? (
        <div className="whitespace-pre-wrap text-xs text-muted-foreground">{item.text}</div>
      ) : null}
      {item.changes?.length ? renderFileChanges(item.changes) : null}
      {item.imageUrl ? (
        <button type="button" onClick={onPreview} className="self-start">
          <Image
            src={item.imageUrl}
            alt={item.title}
            className="max-h-48 rounded-md border border-border object-contain"
          />
        </button>
      ) : null}
    </div>
  );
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

  return (
    <div data-slot="work-item-row" className="rounded-lg border border-border/70 bg-background/60">
      <button
        type="button"
        onClick={hasDetail ? toggleExpanded : undefined}
        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-foreground"
      >
        {renderItemIcon(item)}
        <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
        {item.exitCode !== undefined ? (
          <Badge variant={item.exitCode === 0 ? 'secondary' : 'error'} size="sm">
            {`exit ${item.exitCode}`}
          </Badge>
        ) : null}
        {hasDetail ? (
          expanded ? (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )
        ) : null}
      </button>
      {expanded && hasDetail ? renderDetailBody(item, todos, handlePreview) : null}
    </div>
  );
});
