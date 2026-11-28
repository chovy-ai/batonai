import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type ConversationQuestionChoice,
  ConversationQuestionChoices,
  Input,
} from '@batonai/ui/components';
import { ListChecks, Lock, Question } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type ReactNode, useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { useQuestionShortcuts } from './use-question-shortcuts';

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

function questionIcon(secret: boolean, multiSelect: boolean) {
  return secret ? Lock : multiSelect ? ListChecks : Question;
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
    onChange(questionId, [optionLabel]);
  });

  const changeCustom = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    const text = event.currentTarget.value;
    const base = question?.multiSelect ? selected : [];
    onChange(questionId, text.trim() ? [...base, text.trim()] : base);
  });

  const confirmInput = useQuestionShortcuts(
    enableDigitShortcuts,
    Boolean(entry?.answering),
    labels,
    toggleOption,
    onConfirm,
  );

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
  const PromptIcon = questionIcon(question.secret, question.multiSelect);
  return (
    <div
      data-multi={question.multiSelect}
      data-secret={question.secret}
      className="@container grid min-w-0 gap-1.75 data-[multi=true]:gap-1.5 data-[secret=true]:gap-2.75"
    >
      <div
        data-secret={question.secret}
        className="flex min-h-5.5 min-w-0 items-center justify-between gap-2 px-0.5 data-[secret=true]:px-0"
      >
        <p className="flex min-w-0 items-center gap-2 text-stream-label font-semibold text-foreground">
          <PromptIcon
            size={16}
            aria-hidden="true"
            className="size-4 shrink-0 text-subtle-foreground"
          />
          <span className="min-w-0 question-heading-baseline wrap-anywhere">{label}</span>
        </p>
        {enableDigitShortcuts && choiceOptions.length > 0 && (
          <span
            data-multi={question.multiSelect}
            className="flex h-5.25 w-11 shrink-0 items-center justify-center rounded-full bg-muted font-mono text-stream-chip text-muted-foreground data-[multi=false]:font-semibold data-[multi=true]:rounded-(--baton-radius-thumbnail) data-[multi=true]:w-auto data-[multi=true]:px-2"
          >
            <span className="question-key-baseline">
              {question.multiSelect ? t('multiSelect') : position}
            </span>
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
          onConfirm={onConfirm}
          actions={question.multiSelect && !showCustomInput ? inlineActions : undefined}
        />
      )}
      {showCustomInput && (
        <div
          data-secret={question.secret}
          className="flex min-w-0 items-center gap-4 data-[secret=true]:gap-(--baton-question-secret-gap)"
        >
          <div className="min-w-0 flex-1 [&_input[type=password]]:h-8 [&_input[type=password]]:px-2.5 [&_input[type=password]]:rounded-(--baton-radius-question-action) [&_input[type=password]]:pb-0.5 [&_input[type=password]]:font-mono [&_input[type=password]]:text-stream-label [&_input[type=password]:focus]:ring-shadow-input-neutral">
            <Input
              appearance={choiceOptions.length > 0 ? 'inline' : 'default'}
              size="sm"
              aria-label={t('customAnswerAria', { label })}
              type={question.secret ? 'password' : 'text'}
              placeholder={t('customAnswerPlaceholder')}
              value={custom}
              onChange={changeCustom}
              onKeyDown={confirmInput}
              disabled={entry?.answering}
            />
          </div>
          {inlineActions}
        </div>
      )}
    </div>
  );
});
