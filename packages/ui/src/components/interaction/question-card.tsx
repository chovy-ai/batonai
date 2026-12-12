import { memo } from 'react';
import { ChevronDown, MessageCircleQuestion, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Collapsible } from '../collapsible/collapsible';
import { CollapsiblePanel } from '../collapsible/collapsible-panel';
import { CollapsibleTrigger } from '../collapsible/collapsible-trigger';
import { MarkdownContent } from '../markdown/markdown-content';
import { Spinner } from '../spinner/spinner';
import type {
  QuestionCardLabels,
  QuestionItemView,
  QuestionOptionItem,
} from './question-card-helpers';
import { QuestionCustomInput } from './question-card-input';
import { QuestionOptionsList } from './question-card-options';
import { useQuestionCardState } from './use-question-card-state';

export type { QuestionCardLabels, QuestionItemView, QuestionOptionItem };

export interface QuestionCardProps {
  readonly interactionId: string;
  readonly questions: readonly QuestionItemView[];
  readonly labels: QuestionCardLabels;
  readonly isResponding?: boolean;
  readonly presentation?: 'card' | 'composer';
  readonly defaultCollapsed?: boolean;
  readonly onSubmit: (interactionId: string, answers: Record<string, string[]>) => void;
  readonly onCancel: (interactionId: string) => void;
}

export const QuestionCard = memo(function QuestionCard({
  interactionId,
  questions,
  labels,
  isResponding = false,
  presentation = 'card',
  defaultCollapsed = false,
  onSubmit,
  onCancel,
}: QuestionCardProps) {
  const state = useQuestionCardState({
    interactionId,
    questions,
    isResponding,
    defaultCollapsed,
    onSubmit,
    onCancel,
  });

  const { current, collapsed } = state;
  if (!current) {
    return null;
  }

  return (
    <section
      data-slot="question-card"
      data-presentation={presentation}
      className={cn(
        'flex flex-col text-xs',
        presentation === 'composer'
          ? 'px-3.5 py-2'
          : 'rounded-2xl border border-border/80 bg-card p-3.5 shadow-composer dark:bg-surface-raised dark:shadow-composer-dark',
      )}
    >
      <Collapsible open={!collapsed} onOpenChange={state.handleOpenChange}>
        <div className="flex items-center gap-1">
          <CollapsibleTrigger
            render={
              <button
                type="button"
                data-question-toggle={collapsed ? 'collapsed' : 'expanded'}
                className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-md py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
              />
            }
          >
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <MessageCircleQuestion
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden
              />
              <span className="truncate font-medium text-foreground">
                {current.header || labels.title}
              </span>
              {collapsed ? (
                <span className="min-w-0 flex-1 truncate text-secondary-label">
                  {`· ${current.text}`}
                </span>
              ) : null}
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              {questions.length > 1 ? (
                <Badge variant="secondary" size="sm" className="tabular-nums">
                  {`${state.stepIndex + 1}/${questions.length}`}
                </Badge>
              ) : null}
              <ChevronDown
                aria-hidden
                className={cn(
                  'size-3.5 text-muted-foreground transition-transform',
                  !collapsed && 'rotate-180',
                )}
              />
            </span>
          </CollapsibleTrigger>

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={isResponding}
            aria-label={labels.cancel}
            onClick={state.handleCancel}
            className="size-5 shrink-0 rounded-md text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden />
          </Button>
        </div>

        <CollapsiblePanel>
          <div className="flex flex-col gap-2.5 pt-2">
            <MarkdownContent text={current.text} className="text-sm text-foreground/90" />

            <QuestionOptionsList
              questionId={current.id}
              options={current.options}
              multiSelect={current.multiSelect}
              chosen={state.chosen}
              optimisticLabel={state.optimisticLabel}
              disabled={isResponding}
              onSelect={state.applyOptionSelection}
            />

            {current.allowOther || current.options.length === 0 ? (
              <QuestionCustomInput
                value={state.customValue}
                secret={current.secret}
                disabled={isResponding}
                placeholder={current.secret ? labels.secretPlaceholder : labels.otherPlaceholder}
                onChange={state.handleCustomChange}
              />
            ) : null}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <Button
                variant="ghost"
                size="xs"
                disabled={isResponding}
                onClick={state.handleCancel}
              >
                {labels.cancel}
              </Button>
              <div className="flex items-center gap-1.5">
                {state.stepIndex > 0 ? (
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={isResponding}
                    onClick={state.handlePrev}
                  >
                    {labels.previous}
                  </Button>
                ) : null}
                {!state.isLastStep ? (
                  <Button
                    size="xs"
                    disabled={isResponding || !state.canProceed}
                    onClick={state.handleNext}
                  >
                    {labels.next}
                  </Button>
                ) : (
                  <Button
                    size="xs"
                    disabled={isResponding || !state.canSubmit}
                    onClick={state.handleSubmit}
                  >
                    {isResponding ? <Spinner className="size-3" /> : null}
                    <span>{labels.submit}</span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </section>
  );
});
