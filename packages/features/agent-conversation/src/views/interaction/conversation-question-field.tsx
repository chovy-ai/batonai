import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type ConversationQuestionChoice,
  ConversationQuestionChoices,
  Input,
} from '@batonai/ui/components';
import { ListChecks, Lock, Question } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface ConversationQuestionFieldProps {
  readonly conversationId: string;
  readonly interactionId: string;
  readonly questionId: string;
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
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [custom, setCustom] = useState('');

  const applySelection = usePersistCallback((values: readonly string[]) => {
    setSelected(values);
    if (!question?.multiSelect) {
      setCustom('');
    }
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
    setCustom(text);
    if (!question?.multiSelect) {
      setSelected([]);
    }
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

  const label = question.text || question.header || t('answerFallback');
  const showCustomInput = question.allowOther || choiceOptions.length === 0;
  const PromptIcon = question.secret ? Lock : question.multiSelect ? ListChecks : Question;
  return (
    <div className="grid min-w-0 gap-2">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 text-caption font-semibold text-foreground">
          <PromptIcon
            size={14}
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 truncate">{label}</span>
        </p>
        {enableDigitShortcuts && choiceOptions.length > 0 && (
          <span className="shrink-0 text-micro text-muted-foreground/75">
            {t('pressNumberOrClick')}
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
        />
      )}
      {showCustomInput && (
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 flex-1">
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
