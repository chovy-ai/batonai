import { memo, type ReactNode } from 'react';
import {
  AntigravityLogo,
  Bot,
  Check,
  ChevronRight,
  ClaudeLogo,
  OpenAIBlossom,
  ShieldCheck,
  X,
} from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { QuestionCard } from '../interaction/question-card';
import { Spinner } from '../spinner/spinner';
import * as st from './subtasks-panel-types';

export type {
  SubtaskApprovalScope,
  SubtaskItemView,
  SubtasksPanelLabels,
  SubtasksPanelProps,
} from './subtasks-panel-types';

const BRANDS = {
  claude: ClaudeLogo,
  openai: OpenAIBlossom,
  antigravity: AntigravityLogo,
  generic: Bot,
} as const;

function renderRow(task: st.SubtaskItemView, selectable: boolean): ReactNode {
  const status = st.resolveSubtaskStatusDisplay(task.status);
  const Brand = BRANDS[st.resolveSubtaskProviderBrand(task.targetName)];
  const { title, detail } = st.formatSubtaskRowMeta(task);
  return (
    <>
      <span className={st.SUBTASK_UI_CLASSES.avatar}>
        {status.running ? (
          <Spinner className="size-3.5 text-info" />
        ) : (
          <Brand className="size-3.5" aria-hidden />
        )}
        <span aria-hidden="true" className={cn(st.SUBTASK_UI_CLASSES.dot, status.dotClass)} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate text-xs font-medium text-foreground">{title}</span>
          {task.runningChildren && task.runningChildren > 0 ? (
            <span className="shrink-0 rounded-sm bg-info/10 px-1 py-0.5 text-2xs font-medium tabular-nums text-info-foreground">
              {`+${task.runningChildren}`}
            </span>
          ) : null}
          {task.isOpenInPanel ? (
            <span className="size-1.5 shrink-0 rounded-full bg-primary/70" aria-hidden />
          ) : null}
          <span className="ml-auto shrink-0 text-2xs tabular-nums">
            <span className={status.textClass}>{status.label}</span>
            {task.elapsedLabel ? (
              <span className="text-muted-foreground">{` · ${task.elapsedLabel}`}</span>
            ) : null}
          </span>
        </span>
        {detail || task.updatedAtLabel ? (
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-2xs text-muted-foreground">
            {detail ? (
              <span className={cn('min-w-0 flex-1 truncate', status.failed && 'text-destructive')}>
                {detail}
              </span>
            ) : null}
            {task.updatedAtLabel ? (
              <span className="ml-auto shrink-0 tabular-nums">{task.updatedAtLabel}</span>
            ) : null}
          </span>
        ) : null}
      </span>
      {selectable ? (
        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden />
      ) : null}
    </>
  );
}

export const SubtasksPanel = memo(function SubtasksPanel(props: st.SubtasksPanelProps) {
  const { tasks, loading = false, error, labels, onRetry, onSelectTask } = props;
  const h = st.useSubtasksPanelHandlers(props);

  if (tasks.length === 0) {
    return (
      <div
        data-slot="subtasks-panel"
        className="flex h-full flex-col items-center justify-center gap-2 bg-background p-6 text-center"
      >
        {loading ? (
          <Spinner className="size-4 text-muted-foreground" />
        ) : (
          <Bot className="size-6 text-muted-foreground/60" aria-hidden />
        )}
        <p className="text-sm font-medium text-foreground">
          {loading ? (labels.loading ?? 'Loading…') : (error ?? labels.emptyTitle)}
        </p>
        {!loading && !error ? (
          <p className="max-w-xs text-xs text-muted-foreground">{labels.emptyDescription}</p>
        ) : null}
        {!loading && error && onRetry ? (
          <Button size="xs" variant="outline" onClick={onRetry}>
            {labels.retry ?? 'Retry'}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div data-slot="subtasks-panel" className="flex h-full min-h-0 flex-col bg-background">
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        <ul aria-label="Subtasks" className="flex flex-col gap-0.5">
          {tasks.map((task) => {
            const pending = st.hasPendingSubtaskInteraction(task);
            const id = task.pendingInteractionId;
            const rowCls = cn(st.SUBTASK_UI_CLASSES.rowBase, pending ? 'p-1' : 'p-2');
            return (
              <li
                key={task.taskId}
                data-task-id={task.taskId}
                className={cn(
                  'rounded-md flex flex-col',
                  (task.depth ?? 1) > 1 && 'ml-4 border-l border-border/60 pl-1.5',
                  pending && st.SUBTASK_UI_CLASSES.itemPending,
                )}
              >
                {onSelectTask ? (
                  <button
                    type="button"
                    data-task-id={task.taskId}
                    onClick={h.onSelect}
                    className={cn(rowCls, st.SUBTASK_UI_CLASSES.rowInteractive)}
                  >
                    {renderRow(task, true)}
                  </button>
                ) : (
                  <div className={rowCls}>{renderRow(task, false)}</div>
                )}
                {task.grantUsesCount ? (
                  <div className="mt-1 ml-9 flex items-center gap-1 text-2xs text-muted-foreground">
                    <ShieldCheck className="size-3 shrink-0" aria-hidden />
                    <span>{`${labels.grantUsesLabel ?? 'Granted'}: ${task.grantUsesCount}`}</span>
                  </div>
                ) : null}
                {id && task.pendingKind === 'approval' ? (
                  <div className="mt-2 ml-9 flex flex-wrap items-center gap-1.5">
                    {h.scopes.map(([scope, text]) => (
                      <Button
                        key={scope}
                        variant={scope === 'once' ? 'default' : 'secondary'}
                        size="xs"
                        data-task-id={task.taskId}
                        data-interaction-id={id}
                        data-scope={scope}
                        onClick={h.onDecision}
                      >
                        {scope === 'once' ? <Check className="size-3" aria-hidden /> : null}
                        {text}
                      </Button>
                    ))}
                    <Button
                      variant="outline"
                      size="xs"
                      data-task-id={task.taskId}
                      data-interaction-id={id}
                      data-decision="decline"
                      onClick={h.onDecision}
                    >
                      <X className="size-3" aria-hidden />
                      {labels.decline}
                    </Button>
                  </div>
                ) : null}
                {id && task.pendingKind === 'question' && task.pendingQuestions?.length ? (
                  <div className="mt-2 ml-9">
                    <QuestionCard
                      interactionId={id}
                      questions={task.pendingQuestions}
                      labels={h.questionLabels}
                      onSubmit={h.onAnswer}
                      onCancel={h.onCancelQ}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
      <footer className="flex shrink-0 items-center justify-between border-t border-border/60 bg-background px-2.5 py-1.5 text-2xs text-muted-foreground">
        <span className="min-w-0 truncate tabular-nums">{h.footerSummary}</span>
      </footer>
    </div>
  );
});
