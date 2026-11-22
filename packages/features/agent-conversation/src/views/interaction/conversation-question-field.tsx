import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { ChoiceList, Input, MultiSelect } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

interface ConversationQuestionFieldProps {
  readonly conversationId: string;
  readonly interactionId: string;
  readonly questionId: string;
  readonly onChange: (questionId: string, value: readonly string[]) => void;
}

export const ConversationQuestionField = observer(function ConversationQuestionField({
  conversationId,
  interactionId,
  questionId,
  onChange,
}: ConversationQuestionFieldProps) {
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
  const options = useMemo(
    () =>
      question?.options.map(({ label, description }) => ({
        value: label,
        label,
        description,
      })) ?? [],
    [question],
  );
  const changeSelection = usePersistCallback((values: readonly string[]) => {
    setSelected(values);
    if (!question?.multiSelect) {
      setCustom('');
    }
    onChange(
      questionId,
      question?.multiSelect && custom.trim() ? [...values, custom.trim()] : values,
    );
  });
  const changeSingle = usePersistCallback((value: string) => changeSelection([value]));
  const changeCustom = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    const text = event.currentTarget.value;
    setCustom(text);
    if (!question?.multiSelect) {
      setSelected([]);
    }
    const options = question?.multiSelect ? selected : [];
    onChange(questionId, text.trim() ? [...options, text.trim()] : options);
  });
  if (!question) {
    return null;
  }

  const label = question.text || question.header || '回答';
  return (
    <div className="grid min-w-0 gap-1.5">
      {options.length === 0 && <p className="text-label">{label}</p>}
      {options.length > 0 &&
        (question.multiSelect ? (
          <MultiSelect
            label={label}
            options={options}
            value={selected}
            onValueChange={changeSelection}
            disabled={entry?.answering}
          />
        ) : (
          <ChoiceList
            label={label}
            options={options}
            value={selected[0] ?? ''}
            onValueChange={changeSingle}
            disabled={entry?.answering}
          />
        ))}
      {(question.allowOther || options.length === 0) && (
        <Input
          aria-label={`${label}，自定义回答`}
          type={question.secret ? 'password' : 'text'}
          placeholder="输入回答"
          value={custom}
          onChange={changeCustom}
          disabled={entry?.answering}
        />
      )}
    </div>
  );
});
