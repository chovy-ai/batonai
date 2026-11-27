import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type ConversationQuestionChoice,
  ConversationQuestionChoices,
  Input,
} from '@batonai/ui/components';
import { ListChecks, Lock, Question } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type ReactNode, useEffect, useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface ConversationQuestionFieldProps {
  readonly conversationId: string;
  readonly interactionId: string;
  readonly questionId: string;
  readonly answer?: readonly string[];
  readonly enableDigitShortcuts?: boolean;
  readonly inlineActions?: ReactNode;
  readonly onChange: (questionId: string, value: readonly string[]) => void;
  readonly onConfirm?: () => void;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
}

export const ConversationQuestionField = observer(function ConversationQuestionField({
  conversationId,
  interactionId,
  questionId,
  answer,
  enableDigitShortcuts = false,
  inlineActions,
  onChange,
  onConfirm,
}: ConversationQuestionFieldProps) {
  const t = useTranslator(conversationMessages);
  const entry = useService(IAgentConversationService)
    .conversation(conversationId)
    ?.interactions.get(interactionId);
  const request = entry?.interaction.request;
  const question =
    request && 'questions' in request
      ? request.questions.find(({ id }) => id === questionId)
      : undefined;
  const labels = question?.options.map((option) => option.label) ?? [];
  const selected = answer?.filter((value) => labels.includes(value)) ?? [];
  const custom = answer?.filter((value) => !labels.includes(value)).join('\n') ?? '';

  const applySelection = usePersistCallback((values: readonly string[]) => {
    onChange(
      questionId,
      question?.multiSelect && custom.trim() ? [...values, custom.trim()] : values,
    );
  });

  const toggleOption = usePersistCallback((optionLabel: string) => {
    if (!question || entry?.answering) {
      return;
    }
    if (question.multiSelect) {
      const exists = selected.includes(optionLabel);
      applySelection(
        exists ? selected.filter((item) => item !== optionLabel) : [...selected, optionLabel],
      );
      return;
    }
    applySelection([optionLabel]);
  });

  const changeCustom = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    const text = event.currentTarget.value;
    const base = question?.multiSelect ? selected : [];
    onChange(questionId, text.trim() ? [...base, text.trim()] : base);
  });

  const handleWindowKeyDown = usePersistCallback((event: KeyboardEvent) => {
    if (
      !enableDigitShortcuts ||
      !question ||
      entry?.answering ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      isTypingTarget(event.target)
    ) {
      return;
    }
    if (event.key === 'Enter' && onConfirm) {
      event.preventDefault();
      onConfirm();
      return;
    }
    const digit = Number.parseInt(event.key, 10);
    if (digit >= 1 && digit <= 9) {
      const option = question.options[digit - 1];
      if (option) {
        event.preventDefault();
        toggleOption(option.label);
      }
    }
  });

  useEffect(() => {
    if (!enableDigitShortcuts) {
      return;
    }
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [enableDigitShortcuts]);

  const choiceOptions = useMemo<readonly ConversationQuestionChoice[]>(
    () =>
      question?.options.map(({ label, description }) => ({
        value: label,
        label,
        description,
      })) ?? [],
    [question],
  );

  if (!question) {
    return null;
  }

  const questions = request && 'questions' in request ? request.questions : [];
  const position = `${questions.findIndex((item) => item.id === questionId) + 1} / ${questions.length}`;
  const label = question.text || question.header || t('answerFallback');
  const showCustomInput = question.allowOther || choiceOptions.length === 0;
  return (
    <div
      data-multi={question.multiSelect}
      data-secret={question.secret}
      className="@container grid min-w-0 gap-1.75 data-[multi=true]:gap-1.25 data-[secret=true]:gap-2.5"
    >
      <div
        data-secret={question.secret}
        className="flex min-h-5 min-w-0 items-center justify-between gap-2 px-0.5 data-[secret=true]:px-0"
      >
        <p className="flex min-w-0 items-center gap-1.75 text-caption font-semibold text-foreground">
          <span className="shrink-0 text-muted-foreground">
            {question.secret ? (
              <Lock size={13.5} />
            ) : question.multiSelect ? (
              <ListChecks size={13.5} />
            ) : (
              <Question size={13.5} />
            )}
          </span>
          <span className="min-w-0 -translate-y-(--baton-stream-text-offset) wrap-anywhere">
            {label}
          </span>
        </p>
        {enableDigitShortcuts && choiceOptions.length > 0 && (
          <span
            data-multi={question.multiSelect}
            className="flex h-4.25 w-8.5 shrink-0 -translate-y-0.25 items-center justify-center rounded-full bg-muted font-mono text-stream-chip text-muted-foreground data-[multi=true]:rounded-sm data-[multi=true]:w-18"
          >
            {question.multiSelect ? t('multiSelect') : position}
          </span>
        )}
      </div>
      {choiceOptions.length > 0 && (
        <ConversationQuestionChoices
          label={label}
          options={choiceOptions}
          selected={selected}
          multiSelect={question.multiSelect}
          disabled={entry?.answering}
          onToggle={toggleOption}
          actions={question.multiSelect ? inlineActions : undefined}
        />
      )}
      {showCustomInput && (
        <div className="flex min-w-0 items-center gap-4">
          <div className="min-w-0 flex-1 [&_input[type=password]]:h-7 [&_input[type=password]]:font-mono [&_input[type=password]]:text-caption">
            <Input
              appearance={choiceOptions.length > 0 ? 'inline' : 'default'}
              size="sm"
              aria-label={t('customAnswerAria', { label })}
              type={question.secret ? 'password' : 'text'}
              placeholder={t('customAnswerPlaceholder')}
              value={custom}
              onChange={changeCustom}
              disabled={entry?.answering}
            />
          </div>
          {inlineActions}
        </div>
      )}
    </div>
  );
});
