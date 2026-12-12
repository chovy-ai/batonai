import { memo, useMemo } from 'react';
import { CircleAlert, Folder } from '../../icons';
import { Badge } from '../badge/badge';
import { Image } from '../image/image';
import { toInnerHtml } from '../markdown/html-prop';
import { MarkdownContent } from '../markdown/markdown-content';
import { useHighlightedCode, useResolvedColorScheme } from '../markdown/syntax-highlight';
import { parseAnsiSpans } from './ansi-spans';
import { FileDiffView } from './file-diff-view';
import type { ParsedTodoItem } from './todo-write-parser';
import { WorkItemJsonBlock } from './work-item-json';
import { WorkItemTodoList } from './work-item-todo-list';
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

function resolveDetailKind(item: WorkItemView): 'text' | 'panel' | 'compact-panel' | 'media' {
  if (item.kind === 'reasoning') {
    return 'text';
  }
  if (item.kind === 'image') {
    return 'media';
  }
  return item.changes?.length ? 'compact-panel' : 'panel';
}

function renderCommandBlock(
  command: string,
  cwd: string | undefined,
  commandHtmlProp: { __html: string } | undefined,
) {
  return (
    <div className="flex flex-col gap-1">
      {cwd ? (
        <div className="flex items-center gap-1 text-2xs text-muted-foreground">
          <Folder className="size-3 shrink-0" aria-hidden />
          <span className="truncate font-mono">{cwd}</span>
        </div>
      ) : null}
      {commandHtmlProp ? (
        <div
          className="overflow-x-auto font-mono text-2xs leading-snug text-foreground/85 [&_pre]:m-0 [&_pre]:bg-transparent! [&_pre]:p-0 [&_pre]:whitespace-pre-wrap [&_pre]:wrap-anywhere"
          // Shiki generates static syntax-highlighted spans from the command text.
          dangerouslySetInnerHTML={commandHtmlProp}
        />
      ) : (
        <pre className="overflow-x-auto whitespace-pre-wrap wrap-anywhere font-mono text-2xs leading-snug text-foreground/85">
          <code>{command.trim()}</code>
        </pre>
      )}
    </div>
  );
}

function renderTextBlock(item: WorkItemView, isRunning: boolean) {
  if (!item.text) {
    return null;
  }
  if (item.kind === 'reasoning') {
    return (
      <MarkdownContent
        text={item.text}
        streaming={isRunning}
        className="text-sm leading-relaxed text-foreground"
      />
    );
  }
  return (
    <div className="whitespace-pre-wrap text-xs leading-relaxed text-secondary-label">
      {item.text}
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
  const scheme = useResolvedColorScheme();
  const highlightedCommand = useHighlightedCode(item.command?.trim() ?? '', 'bash');
  const commandHtmlProp = useMemo(
    () => (highlightedCommand ? toInnerHtml(highlightedCommand) : undefined),
    [highlightedCommand],
  );
  const renderedAnsi = useMemo(() => {
    if (!item.output) {
      return null;
    }
    const spans = parseAnsiSpans(item.output, scheme);
    return spans.map((span, idx) =>
      span.className ? (
        <span key={`${idx}:${span.text.slice(0, 8)}`} className={span.className}>
          {span.text}
        </span>
      ) : (
        span.text
      ),
    );
  }, [item.output, scheme]);

  const isRunning = item.status === 'in_progress';
  const showEmptyOutput = item.kind === 'command' && !isRunning && !item.output && !item.error;
  const hasStructuredInput = item.input !== undefined && !todos && !item.command;

  return (
    <WorkLogDetails kind={resolveDetailKind(item)} followLive={isRunning}>
      <div className="flex min-w-0 flex-col gap-2">
        {todos ? <WorkItemTodoList todos={todos} /> : null}
        {item.command ? renderCommandBlock(item.command, item.cwd, commandHtmlProp) : null}
        {renderedAnsi ? (
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap wrap-anywhere font-mono text-2xs leading-relaxed text-muted-foreground">
            <code>{renderedAnsi}</code>
          </pre>
        ) : showEmptyOutput ? (
          <div className="text-2xs italic text-muted-foreground">No output.</div>
        ) : null}
        {renderTextBlock(item, isRunning)}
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
        {item.result !== undefined ? (
          <WorkItemJsonBlock label="Result" value={item.result} />
        ) : null}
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
      </div>
    </WorkLogDetails>
  );
});
