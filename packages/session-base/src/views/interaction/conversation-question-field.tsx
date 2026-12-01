import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Collapsible, ConversationQuestionChoices, Input } from '@batonai/ui/components';
import { ChevronDown, ChevronRight, Lock, Question } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useMemo } from 'react';
import { ISessionBaseService, type QuestionDraft } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';

export const ConversationQuestionField = observer(function ConversationQuestionField({
  sessionKey,
  interactionId,
  questionId,
  index,
  expanded,
  onExpandedChange,
  draft,
  disabled,
  onSelect,
  onTextChange,
}: {
  readonly sessionKey: string;
  readonly interactionId: string;
  readonly questionId: string;
  readonly index: number;
  readonly expanded: boolean;
  readonly onExpandedChange: (open: boolean) => void;
  readonly draft: QuestionDraft;
  readonly disabled: boolean;
  readonly onSelect: (value: string) => void;
  readonly onTextChange: (value: string) => void;
}) {
  const t = useTranslator(conversationMessages);
  const request = useService(ISessionBaseService)
    .session(sessionKey)
    ?.interactions.get(interactionId)?.interaction.request;
  const questions = request && 'questions' in request ? request.questions : undefined;
  const question = questions?.[index];
  const textChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    onTextChange(event.currentTarget.value),
  );
  const choices = useMemo(
    () =>
      question?.options.map(({ label, description }) => ({ value: label, label, description })) ??
      [],
    [question],
  );

  if (!question || !questions || question.id !== questionId) {
    return null;
  }
  const label = question.text || question.header || t('answerFallback');
  const PromptIcon = question.secret ? Lock : Question;
  const optionsAndInput = (
    <>
      <ConversationQuestionChoices
        label={label}
        options={choices}
        selected={draft.selected}
        multiSelect={question.multiSelect}
        showShortcuts={question.multiSelect}
        disabled={disabled}
        onToggle={onSelect}
      />
      {(question.allowOther || choices.length === 0) && (
        <Input
          appearance={choices.length ? 'inline' : 'default'}
          size="sm"
          aria-label={t('customAnswerAria', { label })}
          type={question.secret ? 'password' : 'text'}
          autoComplete={question.secret ? 'off' : undefined}
          placeholder={t('customAnswerPlaceholder')}
          value={draft.custom}
          onChange={textChange}
          disabled={disabled}
        />
      )}
    </>
  );
  const count = t('questionPosition', { current: index + 1, total: questions.length });
  if (question.multiSelect) {
    const heading = question.header?.trim();
    const title = heading && heading !== label ? heading : t('multipleChoice');
    const Chevron = expanded ? ChevronDown : ChevronRight;
    return (
      <Collapsible
        appearance="plain"
        open={expanded}
        onOpenChange={onExpandedChange}
        showIndicator={false}
        title={title}
        subtitle={expanded ? undefined : label}
        summary={
          <span className="ms-auto inline-flex shrink-0 items-center gap-1.5 text-caption text-muted-foreground">
            {questions.length > 1 && (
              <span aria-hidden="true">
                {index + 1}/{questions.length}
              </span>
            )}
            <span className="sr-only">{count}</span>
            <Chevron size={14} aria-hidden="true" />
          </span>
        }
      >
        <div className="grid min-w-0 gap-1">
          <p className="px-2 text-label text-foreground" dir="auto">
            {label}
          </p>
          {optionsAndInput}
        </div>
      </Collapsible>
    );
  }
  return (
    <div className="@container grid min-w-0 gap-2">
      <div className="flex min-h-5.5 min-w-0 items-start justify-between gap-2 px-0.5">
        <p className="flex min-w-0 items-start gap-2 text-stream-label font-semibold text-foreground">
          <PromptIcon
            size={16}
            aria-hidden="true"
            className="size-4 shrink-0 text-subtle-foreground"
          />
          <span className="min-w-0 wrap-anywhere" dir="auto">
            {label}
          </span>
        </p>
        <span
          aria-hidden="true"
          className="flex h-5.25 shrink-0 items-center rounded-full bg-muted px-2 font-mono text-stream-chip text-muted-foreground"
        >
          {index + 1}/{questions.length}
        </span>
      </div>
      <span className="sr-only">{count}</span>
      {optionsAndInput}
    </div>
  );
});
