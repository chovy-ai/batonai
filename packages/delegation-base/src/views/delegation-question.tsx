import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, ConversationQuestionChoices, Input } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useMemo, useState } from 'react';
import { IDelegationBaseService } from '../delegation-base/delegation-base.interface';
export const DelegationQuestion = observer(function DelegationQuestion({
  taskId,
}: {
  readonly taskId: string;
}) {
  const service = useService(IDelegationBaseService),
    task = service.task(taskId),
    pending = service.pending(taskId);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [page, setPage] = useState(0);
  const request = task?.interaction?.request,
    questions = request && 'questions' in request ? request.questions : [];
  const question = questions[Math.min(page, questions.length - 1)];
  const options = useMemo(
    () => question?.options.map((o) => ({ value: o.label, ...o })) ?? [],
    [question],
  );
  const toggle = usePersistCallback((value: string) => {
    if (!question) {
      return;
    }
    setAnswers((previous) => {
      const values = previous[question.id] ?? [];
      return {
        ...previous,
        [question.id]: question.multiSelect
          ? values.includes(value)
            ? values.filter((v) => v !== value)
            : [...values, value]
          : [value],
      };
    });
  });
  const custom = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    if (question) {
      const value = event.target.value;
      setAnswers((previous) => ({
        ...previous,
        [question.id]: [
          ...(question.multiSelect
            ? (previous[question.id] ?? []).filter((answer) =>
                question.options.some((option) => option.label === answer),
              )
            : []),
          ...(value ? [value] : []),
        ],
      }));
    }
  });
  const submit = usePersistCallback(() => {
    if (task?.interaction) {
      service.answerQuestion(taskId, task.interaction.interactionId, {
        status: 'answered',
        answers,
      });
    }
  });
  const cancel = usePersistCallback(() => {
    if (task?.interaction) {
      service.answerQuestion(taskId, task.interaction.interactionId, { status: 'cancelled' });
    }
  });
  const previous = usePersistCallback(() => setPage((n) => Math.max(0, n - 1))),
    next = usePersistCallback(() => setPage((n) => n + 1));
  if (!question) {
    return null;
  }
  const selected = answers[question.id] ?? [],
    labels = options.map((o) => o.label),
    other = selected.filter((value) => !labels.includes(value)).join('\n');
  return (
    <div className="grid min-w-0 gap-2 rounded-lg bg-sidebar p-3 ring-shadow-control">
      {task?.question?.note && (
        <p className="text-caption text-muted-foreground">{task.question.note}</p>
      )}
      <p className="text-label font-medium">{question.text || question.header}</p>
      <ConversationQuestionChoices
        label={question.text}
        options={options}
        selected={selected}
        multiSelect={question.multiSelect}
        disabled={pending.busy}
        onToggle={toggle}
      />
      {(question.allowOther || !options.length) && (
        <Input
          aria-label={question.text}
          type={question.secret ? 'password' : 'text'}
          value={other}
          onChange={custom}
          disabled={pending.busy}
        />
      )}
      <div className="flex justify-end gap-2">
        <Button size="xs" variant="ghost" onClick={cancel} disabled={pending.busy}>
          跳过
        </Button>
        {page > 0 && (
          <Button size="xs" variant="ghost" onClick={previous}>
            上一题
          </Button>
        )}
        <Button
          size="xs"
          onClick={page < questions.length - 1 ? next : submit}
          disabled={
            pending.busy ||
            !selected.some((v) => v.trim()) ||
            (page === questions.length - 1 &&
              !questions.every((q) => answers[q.id]?.some((v) => v.trim())))
          }
        >
          {page < questions.length - 1 ? '下一题' : '回答'}
        </Button>
      </div>
    </div>
  );
});
