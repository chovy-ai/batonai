import { memo } from 'react';
import { CheckCircle2, Circle, ListTodo } from '../../icons';
import { cn } from '../../lib/cn';
import { Image } from '../image/image';
import { Spinner } from '../spinner/spinner';
import type { ParsedTodoItem } from './todo-write-parser';
import type { WorkItemFileChange, WorkItemView } from './work-item-row';

export interface WorkItemDetailProps {
  readonly item: WorkItemView;
  readonly todos?: readonly ParsedTodoItem[];
  readonly onPreview: () => void;
}

function renderTodoChecklist(todos: readonly ParsedTodoItem[]) {
  return (
    <div className="flex flex-col gap-1 py-0.5">
      <div className="flex items-center gap-1.5 text-2xs font-medium text-muted-foreground">
        <ListTodo className="size-3" aria-hidden />
        <span>TodoWrite</span>
      </div>
      {todos.map((todo) => (
        <div key={todo.content} className="flex items-center gap-1.5 text-xs">
          {todo.status === 'completed' ? (
            <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-hidden />
          ) : todo.status === 'in_progress' ? (
            <Spinner className="size-3.5 shrink-0 text-info" />
          ) : (
            <Circle className="size-3.5 shrink-0 text-icon-muted" aria-hidden />
          )}
          <span
            className={
              todo.status === 'completed' ? 'text-muted-foreground line-through' : 'text-foreground'
            }
          >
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
        <div key={`${change.kind}:${change.path}`} className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 font-mono text-2xs">
            <span
              className={cn(
                'shrink-0 uppercase',
                change.kind === 'add'
                  ? 'text-diff-addition-foreground'
                  : change.kind === 'delete'
                    ? 'text-diff-deletion-foreground'
                    : 'text-info-foreground',
              )}
            >
              {change.kind}
            </span>
            <span className="truncate text-foreground">{change.path}</span>
          </div>
          {change.diff ? (
            <pre className="max-h-48 overflow-auto rounded-lg bg-secondary/70 px-2.5 py-2 font-mono text-2xs leading-snug text-muted-foreground dark:bg-input/30">
              <code>{change.diff}</code>
            </pre>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export const WorkItemDetail = memo(function WorkItemDetail({
  item,
  todos,
  onPreview,
}: WorkItemDetailProps) {
  return (
    <div className="ms-7 mt-0.5 mb-1.5 flex max-h-96 flex-col gap-2 overflow-auto px-0.5 py-1 text-xs select-text">
      {todos ? renderTodoChecklist(todos) : null}
      {item.command ? (
        <pre className="overflow-x-auto rounded-lg bg-secondary/80 px-2.5 py-2 font-mono text-2xs leading-snug text-foreground dark:bg-input/32">
          <code>{item.command}</code>
        </pre>
      ) : null}
      {item.output ? (
        <pre className="max-h-56 overflow-auto rounded-lg bg-secondary/50 px-2.5 py-2 font-mono text-2xs leading-snug text-muted-foreground dark:bg-input/20">
          <code>{item.output}</code>
        </pre>
      ) : null}
      {item.text ? (
        <div className="whitespace-pre-wrap text-xs leading-relaxed text-secondary-label">
          {item.text}
        </div>
      ) : null}
      {item.changes?.length ? renderFileChanges(item.changes) : null}
      {item.imageUrl ? (
        <button type="button" onClick={onPreview} className="cursor-zoom-in self-start">
          <Image
            src={item.imageUrl}
            alt={item.title}
            className="max-h-48 rounded-lg border border-border/70 object-contain"
          />
        </button>
      ) : null}
    </div>
  );
});
