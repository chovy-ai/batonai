import { memo, useMemo } from 'react';
import { CheckCircle2, Circle, CircleAlert, Folder, ListTodo } from '../../icons';
import { Badge } from '../badge/badge';
import { Image } from '../image/image';
import { MarkdownContent } from '../markdown/markdown-content';
import { Spinner } from '../spinner/spinner';
import { parseAnsiSpans } from './ansi-spans';
import { FileDiffView } from './file-diff-view';
import type { ParsedTodoItem } from './todo-write-parser';
import { WorkItemJsonBlock } from './work-item-json';
import type { WorkItemErrorView, WorkItemView } from './work-item-types';
import { WorkLogDetails } from './work-log-details';

export interface WorkItemDetailProps {
  readonly item: WorkItemView;
  readonly todos?: readonly ParsedTodoItem[];
  readonly onPreview: () => void;
  readonly onLoadChangeDiff?: (changeIndex: number) => void;
  readonly onOpenDiff?: (path: string) => void;
  readonly loadFullDiffLabel?: string;
  readonly openDiffLabel?: string;
}

function renderTodoChecklist(todos: readonly ParsedTodoItem[]) {
  const doneCount = todos.filter((todo) => todo.status === 'completed').length;
  return (
    <div className="flex flex-col gap-1 py-0.5">
      <div className="flex items-center gap-1.5 text-2xs font-medium text-muted-foreground">
        <ListTodo className="size-3" aria-hidden />
        <span>TodoWrite</span>
        <span className="tabular-nums">{`${doneCount}/${todos.length}`}</span>
      </div>
      {todos.map((todo, index) => (
        <div key={`${index}:${todo.content}`} className="flex items-start gap-1.5 text-xs">
          {todo.status === 'completed' ? (
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
          ) : todo.status === 'in_progress' ? (
            <Spinner className="mt-0.5 size-3.5 shrink-0 text-info" />
          ) : (
            <Circle className="mt-0.5 size-3.5 shrink-0 text-icon-muted" aria-hidden />
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            <span
              className={
                todo.status === 'completed'
                  ? 'text-muted-foreground line-through'
                  : 'text-foreground'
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
}

function renderCommandBlock(command: string, cwd?: string) {
  return (
    <div className="flex flex-col gap-1">
      {cwd ? (
        <div className="flex items-center gap-1 text-2xs text-muted-foreground">
          <Folder className="size-3 shrink-0" aria-hidden />
          <span className="truncate font-mono">{cwd}</span>
        </div>
      ) : null}
      <pre className="overflow-x-auto rounded-lg bg-secondary/80 px-2.5 py-2 font-mono text-2xs leading-snug text-foreground dark:bg-input/32">
        <code>
          <span className="mr-1.5 text-muted-foreground select-none">$</span>
          {command}
        </code>
      </pre>
    </div>
  );
}

function renderErrorAlert(error: WorkItemErrorView) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-error/30 bg-error-surface/60 px-2.5 py-2 text-xs text-error-foreground"
    >
      <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {error.code !== undefined ? (
          <Badge variant="outline" size="sm" className="self-start font-mono text-2xs">
            {`code ${error.code}`}
          </Badge>
        ) : null}
        <p className="whitespace-pre-wrap wrap-anywhere leading-relaxed">{error.msg}</p>
      </div>
    </div>
  );
}

export const WorkItemDetail = memo(function WorkItemDetail({
  item,
  todos,
  onPreview,
  onLoadChangeDiff,
  onOpenDiff,
  loadFullDiffLabel,
  openDiffLabel,
}: WorkItemDetailProps) {
  const renderedAnsi = useMemo(() => {
    if (!item.output) {
      return null;
    }
    const spans = parseAnsiSpans(item.output);
    return spans.map((span, idx) =>
      span.className ? (
        <span key={`${idx}:${span.text.slice(0, 8)}`} className={span.className}>
          {span.text}
        </span>
      ) : (
        span.text
      ),
    );
  }, [item.output]);

  const isRunning = item.status === 'in_progress';
  const showEmptyOutput = item.kind === 'command' && !isRunning && !item.output && !item.error;
  const hasStructuredInput = item.input !== undefined && !todos && !item.command;

  return (
    <WorkLogDetails followLive={isRunning}>
      {todos ? renderTodoChecklist(todos) : null}
      {item.command ? renderCommandBlock(item.command, item.cwd) : null}

      {renderedAnsi ? (
        <pre className="max-h-56 overflow-auto rounded-lg bg-secondary/50 px-2.5 py-2 font-mono text-2xs leading-snug text-muted-foreground dark:bg-input/20">
          <code>{renderedAnsi}</code>
        </pre>
      ) : showEmptyOutput ? (
        <div className="px-1 text-2xs italic text-muted-foreground">No output.</div>
      ) : null}

      {item.text && item.kind === 'reasoning' ? (
        <MarkdownContent
          text={item.text}
          streaming={isRunning}
          className="text-xs leading-relaxed text-secondary-label"
        />
      ) : item.text ? (
        <div className="whitespace-pre-wrap text-xs leading-relaxed text-secondary-label">
          {item.text}
        </div>
      ) : null}

      {item.changes?.length ? (
        <div className="flex flex-col gap-2">
          {item.changes.map((change, idx) => (
            <FileDiffView
              key={`${idx}:${change.kind}:${change.path}`}
              index={change.index ?? idx}
              path={change.path}
              kind={change.kind}
              movePath={change.movePath}
              diff={change.diff}
              incomplete={item.changesIncomplete}
              loadFullDiffLabel={loadFullDiffLabel}
              openDiffLabel={openDiffLabel}
              onLoadChangeDiff={onLoadChangeDiff}
              onOpenDiff={onOpenDiff}
            />
          ))}
        </div>
      ) : null}

      {hasStructuredInput ? <WorkItemJsonBlock label="Input" value={item.input} /> : null}
      {item.result !== undefined ? <WorkItemJsonBlock label="Result" value={item.result} /> : null}
      {item.error ? renderErrorAlert(item.error) : null}

      {item.imageUrl ? (
        <button type="button" onClick={onPreview} className="cursor-zoom-in self-start">
          <Image
            src={item.imageUrl}
            alt={item.title}
            className="max-h-48 rounded-lg border border-border/70 object-contain"
          />
        </button>
      ) : null}
    </WorkLogDetails>
  );
});
