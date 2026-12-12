import { type ChangeEvent, type MouseEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { MessageCircleQuestion } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { Kbd } from '../kbd/kbd';

export interface QuestionOptionItem {
  readonly label: string;
  readonly description?: string;
}

export interface QuestionItemView {
  readonly id: string;
  readonly header?: string;
  readonly text: string;
  readonly options: readonly QuestionOptionItem[];
  readonly multiSelect: boolean;
  readonly allowOther: boolean;
  readonly secret: boolean;
}

export interface QuestionCardLabels {
  readonly title: string;
  readonly otherPlaceholder: string;
  readonly secretPlaceholder: string;
  readonly previous: string;
  readonly next: string;
  readonly submit: string;
  readonly cancel: string;
}

export interface QuestionCardProps {
  readonly interactionId: string;
  readonly questions: readonly QuestionItemView[];
  readonly labels: QuestionCardLabels;
  readonly onSubmit: (interactionId: string, answers: Record<string, string[]>) => void;
  readonly onCancel: (interactionId: string) => void;
}

export const QuestionCard = memo(function QuestionCard({
  interactionId,
  questions,
  labels,
  onSubmit,
  onCancel,
}: QuestionCardProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>({});
  const [customMap, setCustomMap] = useState<Record<string, string>>({});

  const current = questions[stepIndex];

  const handleOptionClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const label = event.currentTarget.dataset.optionLabel;
    if (!current || !label) {
      return;
    }
    setSelectedMap((prev) => {
      const existing = prev[current.id] ?? [];
      if (current.multiSelect) {
        const next = existing.includes(label)
          ? existing.filter((item) => item !== label)
          : [...existing, label];
        return { ...prev, [current.id]: next };
      }
      return { ...prev, [current.id]: [label] };
    });
  });

  const handleCustomChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    if (!current) {
      return;
    }
    const nextValue = event.target.value;
    setCustomMap((prev) => ({ ...prev, [current.id]: nextValue }));
  });

  const handlePrev = usePersistCallback(() => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  });

  const handleNext = usePersistCallback(() => {
    setStepIndex((prev) => Math.min(questions.length - 1, prev + 1));
  });

  const handleSubmit = usePersistCallback(() => {
    const result: Record<string, string[]> = {};
    for (const question of questions) {
      const picked = [...(selectedMap[question.id] ?? [])];
      const custom = (customMap[question.id] ?? '').trim();
      if (custom) {
        picked.push(custom);
      }
      result[question.id] = picked;
    }
    onSubmit(interactionId, result);
  });

  const handleCancel = usePersistCallback(() => {
    onCancel(interactionId);
  });

  if (!current) {
    return null;
  }

  const chosen = selectedMap[current.id] ?? [];
  const customValue = customMap[current.id] ?? '';
  const isLastStep = stepIndex >= questions.length - 1;

  return (
    <section
      data-slot="question-card"
      className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-3.5 text-xs shadow-composer dark:bg-surface-raised dark:shadow-composer-dark"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageCircleQuestion className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="font-medium text-foreground">{current.header || labels.title}</span>
        </div>
        {questions.length > 1 ? (
          <Badge variant="secondary" size="sm">
            {`${stepIndex + 1} / ${questions.length}`}
          </Badge>
        ) : null}
      </div>

      <p className="text-sm text-foreground">{current.text}</p>

      {current.options.length > 0 ? (
        <div className="flex flex-col gap-1">
          {current.options.map((option, index) => {
            const active = chosen.includes(option.label);
            return (
              <button
                key={option.label}
                type="button"
                data-option-label={option.label}
                onClick={handleOptionClick}
                className={cn(
                  'flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                  active ? 'bg-accent text-accent-foreground' : 'hover:bg-muted/70',
                )}
              >
                <Kbd className="mt-0.5 shrink-0">{index + 1}</Kbd>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{option.label}</span>
                  {option.description ? (
                    <span className="text-2xs text-muted-foreground">{option.description}</span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {current.allowOther || current.options.length === 0 ? (
        <Input
          size="sm"
          type={current.secret ? 'password' : 'text'}
          value={customValue}
          onChange={handleCustomChange}
          placeholder={current.secret ? labels.secretPlaceholder : labels.otherPlaceholder}
        />
      ) : null}

      <div className="flex items-center justify-between gap-2 pt-1">
        <Button variant="ghost" size="xs" onClick={handleCancel}>
          {labels.cancel}
        </Button>
        <div className="flex items-center gap-1.5">
          {stepIndex > 0 ? (
            <Button variant="outline" size="xs" onClick={handlePrev}>
              {labels.previous}
            </Button>
          ) : null}
          {!isLastStep ? (
            <Button size="xs" onClick={handleNext}>
              {labels.next}
            </Button>
          ) : (
            <Button size="xs" onClick={handleSubmit}>
              {labels.submit}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
});
