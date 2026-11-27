import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, type ComposerAction, MessageComposer, Textarea } from '@batonai/ui/components';
import { Paperclip } from '@batonai/ui/icons';
import { type ChangeEvent, memo, useMemo, useState } from 'react';
import { taskBoardMessages } from '../i18n';

export interface IssueCommentComposerProps {
  readonly submitting?: boolean;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly onSubmit: (content: string) => Promise<void> | void;
}

export const IssueCommentComposer = memo(function IssueCommentComposer({
  submitting = false,
  disabled = false,
  placeholder,
  onSubmit,
}: IssueCommentComposerProps) {
  const t = useTranslator(taskBoardMessages);
  const [draft, setDraft] = useState('');

  const trimmed = draft.trim();
  const canSend = Boolean(trimmed) && !submitting && !disabled;

  const handleDraftChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.target.value);
  });

  const handleSubmit = usePersistCallback(async () => {
    const content = draft.trim();
    if (!content || submitting || disabled) {
      return;
    }
    setDraft('');
    try {
      await onSubmit(content);
    } catch {
      setDraft(content);
    }
  });

  const handleActivate = usePersistCallback(() => {
    void handleSubmit();
  });

  const submitAction: ComposerAction = useMemo(
    () => ({
      label: t('sendComment'),
      intent: 'send',
      status: submitting ? 'pending' : canSend ? 'ready' : 'disabled',
      onActivate: handleActivate,
    }),
    [canSend, submitting, t],
  );

  return (
    <MessageComposer
      appearance="comment"
      label={t('commentLabel')}
      active={Boolean(trimmed)}
      editor={
        <Textarea
          variant="comment"
          value={draft}
          onChange={handleDraftChange}
          placeholder={placeholder ?? t('commentPlaceholder')}
          aria-label={t('commentLabel')}
          disabled={disabled || submitting}
          rows={1}
        />
      }
      tools={
        <Button size="icon-xs" variant="ghost" aria-label={t('attachFile')} disabled={disabled}>
          <Paperclip size={14} aria-hidden="true" className="text-muted-foreground" />
        </Button>
      }
      submitAction={submitAction}
    />
  );
});
