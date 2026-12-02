import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationQuestionActions } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useLayoutEffect, useRef, useState } from 'react';
import { ISessionBaseService, type QuestionDraft } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { ConversationQuestionField } from './conversation-question-field';
import { interactionTarget } from './interaction-target';
import { useQuestionShortcuts } from './use-question-shortcuts';

const emptyDraft: QuestionDraft = { selected: [], custom: '' };

function answerValues(draft: QuestionDraft): string[] {
  const custom = draft.custom.trim();
  return custom && !draft.selected.includes(custom)
    ? [...draft.selected, custom]
    : [...draft.selected];
}

export const ConversationQuestions = observer(function ConversationQuestions({
  sessionKey,
  interactionId,
  onDismissFocus,
}: {
  readonly sessionKey: string;
  readonly interactionId: string;
  readonly onDismissFocus: () => void;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const session = service.session(sessionKey);
  const entry = session?.interactions.get(interactionId);
  const request = entry?.interaction.request;
  const questions = request && 'questions' in request ? request.questions : undefined;
  const [startPage, setStartPage] = useState(() => {
    const secret = questions?.findIndex((question) => question.secret) ?? -1;
    return secret >= 0 && secret < (entry?.questionIndex ?? 0) ? secret : undefined;
  });
  const [secretDrafts, setSecretDrafts] = useState<ReadonlyMap<string, QuestionDraft>>(
    () => new Map(),
  );
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = panel.current;
    return () => {
      if (element?.contains(document.activeElement)) {
        onDismissFocus();
      }
    };
  }, [onDismissFocus]);
  const page = startPage ?? entry?.questionIndex ?? 0;
  const current = questions?.[page];
  const draftFor = (question: { id: string; secret: boolean }) =>
    (question.secret ? secretDrafts : entry?.questionDraft)?.get(question.id) ?? emptyDraft;
  const [collapsedId, setCollapsedId] = useState<string>();
  const expanded = !current || collapsedId !== current.id;
  const changeExpanded = usePersistCallback((open: boolean) =>
    setCollapsedId(open ? undefined : current?.id),
  );
  const draft = current ? draftFor(current) : emptyDraft;
  const blocked =
    session?.sync.status !== 'live' ||
    session.sending ||
    session.answering ||
    service.composer(sessionKey).savingQueueEdit;
  const last = page === (questions?.length ?? 0) - 1;
  const ready = Boolean(
    current &&
      answerValues(draft).length &&
      (!last || questions?.every((question) => answerValues(draftFor(question)).length)),
  );

  const change = usePersistCallback((value: QuestionDraft) => {
    if (!current || blocked) {
      return;
    }
    if (current.secret) {
      setSecretDrafts((previous) => new Map(previous).set(current.id, value));
    } else {
      service.setQuestionDraft(sessionKey, interactionId, current.id, value);
    }
  });
  const navigate = (index: number) => {
    panel.current?.focus({ preventScroll: true });
    setStartPage(undefined);
    setCollapsedId(undefined);
    service.setQuestionIndex(sessionKey, interactionId, index);
  };
  const previous = usePersistCallback(() => {
    if (!blocked && page > 0) {
      navigate(page - 1);
    }
  });
  const confirm = usePersistCallback(() => {
    if (blocked || !ready || !questions) {
      return;
    }
    if (last) {
      panel.current?.focus({ preventScroll: true });
      const answers = Object.fromEntries(
        questions.map((question) => [question.id, answerValues(draftFor(question))]),
      );
      service.answer(sessionKey, interactionId, { status: 'answered', answers });
    } else {
      navigate(page + 1);
    }
  });
  const cancel = usePersistCallback(() => {
    if (!blocked) {
      panel.current?.focus({ preventScroll: true });
      service.answer(sessionKey, interactionId, { status: 'cancelled' });
    }
  });
  const select = usePersistCallback((label: string) => {
    if (!current || blocked) {
      return;
    }
    if (!current.multiSelect) {
      change({ selected: [label], custom: '' });
      return;
    }
    const selected = draft.selected.includes(label)
      ? draft.selected.filter((value) => value !== label)
      : [...draft.selected, label];
    change({ ...draft, selected });
  });
  const changeText = usePersistCallback((custom: string) =>
    change({ custom, selected: current?.multiSelect ? draft.selected : [] }),
  );
  const shortcuts = useQuestionShortcuts({
    blocked,
    panel,
    multiSelect: current?.multiSelect === true,
    options: expanded ? current?.options : undefined,
    onSelect: select,
    onConfirm: confirm,
    ready,
  });

  if (!session || !entry || !current || !questions) {
    return null;
  }
  return (
    <section
      ref={panel}
      id={interactionTarget(sessionKey, interactionId)}
      tabIndex={-1}
      data-slot="conversation-questions"
      data-interaction-id={interactionId}
      aria-label={t('questionsRegion')}
      aria-busy={entry.answering || undefined}
      onKeyDown={shortcuts}
      data-multiple={current.multiSelect || undefined}
      className="baton-conversation baton-scrollbar grid max-h-72 min-w-0 gap-2 overflow-auto rounded-(--baton-radius-sheet) bg-sidebar p-3 ring-shadow-control focus-visible:outline-2 focus-visible:outline-ring data-multiple:mx-2 data-multiple:-mb-2 data-multiple:rounded-b-none data-multiple:bg-background data-multiple:px-2 data-multiple:pt-0 data-multiple:pb-2 @xl:data-multiple:mx-4"
    >
      <ConversationQuestionField
        key={current.id}
        sessionKey={sessionKey}
        interactionId={interactionId}
        questionId={current.id}
        index={page}
        expanded={expanded}
        onExpandedChange={changeExpanded}
        draft={draft}
        disabled={blocked}
        onSelect={select}
        onTextChange={changeText}
      />
      <ConversationQuestionActions
        confirmLabel={t(last ? 'confirm' : 'nextQuestion')}
        skipLabel={t('skip')}
        previousLabel={t('previousQuestion')}
        busy={entry.answering}
        disabled={blocked}
        confirmDisabled={!ready}
        onConfirm={confirm}
        onSkip={cancel}
        onPrevious={page > 0 ? previous : undefined}
      />
      {session.sync.status !== 'live' && (
        <p role="status" className="text-caption text-muted-foreground">
          {t('interactionReconnecting')}
        </p>
      )}
      {entry.error && (
        <p role="alert" className="text-caption text-destructive">
          {entry.error.message}
        </p>
      )}
    </section>
  );
});
