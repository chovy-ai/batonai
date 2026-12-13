import { memo } from 'react';
import { CheckCircle2, Circle } from '../../icons';
import { Spinner } from '../spinner/spinner';
import type { ParsedTodoItem } from './todo-write-parser';

export interface WorkItemTodoListProps {
  readonly todos: readonly ParsedTodoItem[];
}

export const WorkItemTodoList = memo(function WorkItemTodoList({ todos }: WorkItemTodoListProps) {
  return (
    <div className="flex flex-col gap-1 py-0.5">
      {todos.map((todo, index) => (
        <div key={`${index}:${todo.content}`} className="flex items-start gap-1.5 text-xs">
          {todo.status === 'completed' ? (
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
          ) : todo.status === 'in_progress' ? (
            <Spinner className="mt-0.5 size-3.5 shrink-0 text-primary" />
          ) : (
            <Circle className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/40" aria-hidden />
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            <span
              className={
                todo.status === 'in_progress'
                  ? 'text-foreground/90'
                  : todo.status === 'completed'
                    ? 'text-muted-foreground dark:text-muted-foreground/80'
                    : 'text-muted-foreground'
              }
            >
              {todo.content}
            </span>
            {todo.status === 'in_progress' && todo.activeForm ? (
              <span className="text-2xs text-muted-foreground">{todo.activeForm}</span>
            ) : null}
          </span>
        </div>
      ))}
    </div>
  );
});
