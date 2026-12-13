import { memo } from 'react';
import { ChevronDown, MessageCircleQuestion, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Collapsible } from '../collapsible/collapsible';
import { CollapsiblePanel } from '../collapsible/collapsible-panel';
import { CollapsibleTrigger } from '../collapsible/collapsible-trigger';
import { MarkdownContent } from '../markdown/markdown-content';
import { QuestionCardFooter } from './question-card-footer';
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
  readonly externalFooter?: boolean;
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
  externalFooter = false,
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
  const isComposer = presentation === 'composer';

  return (
    <section
      data-slot="question-card"
      data-presentation={presentation}
      className={cn(
        'flex flex-col text-xs',
        isComposer
          ? 'px-4 py-1.5'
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
              {!isComposer ? (
                <MessageCircleQuestion
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
              ) : null}
              <span
                className={cn(
                  'truncate',
                  isComposer ? 'text-muted-foreground' : 'font-medium text-foreground',
                )}
              >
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
                isComposer ? (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {`${state.stepIndex + 1}/${questions.length}`}
                  </span>
                ) : (
                  <Badge variant="secondary" size="sm" className="tabular-nums">
                    {`${state.stepIndex + 1}/${questions.length}`}
                  </Badge>
                )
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
          <div className={cn('flex flex-col gap-2 pt-1.5', isComposer && 'ps-1.5')}>
            <MarkdownContent text={current.text} className="text-sm text-foreground/85" />

            <QuestionOptionsList
              questionId={current.id}
              options={current.options}
              multiSelect={current.multiSelect}
              chosen={state.chosen}
              optimisticLabel={state.optimisticLabel}
              shortcutPrefix={state.shortcutPrefix}
              disabled={isResponding}
              onSelect={state.applyOptionSelection}
            />

            {!externalFooter && (current.allowOther || current.options.length === 0) ? (
              <QuestionCustomInput
                value={state.customValue}
                secret={current.secret}
                disabled={isResponding}
                placeholder={current.secret ? labels.secretPlaceholder : labels.otherPlaceholder}
                onChange={state.handleCustomChange}
              />
            ) : null}

            {!externalFooter ? (
              <QuestionCardFooter
                labels={labels}
                isResponding={isResponding}
                stepIndex={state.stepIndex}
                isLastStep={state.isLastStep}
                canProceed={state.canProceed}
                canSubmit={state.canSubmit}
                onCancel={state.handleCancel}
                onPrev={state.handlePrev}
                onNext={state.handleNext}
                onSubmit={state.handleSubmit}
              />
            ) : null}
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </section>
  );
});
