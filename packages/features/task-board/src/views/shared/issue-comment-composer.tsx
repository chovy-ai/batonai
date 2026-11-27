import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  type ComposerAction,
  MessageComposer,
  Textarea,
  Tooltip,
} from '@batonai/ui/components';
import { AtSign, Paperclip } from '@batonai/ui/icons';
import { type ChangeEvent, memo, useMemo, useRef, useState } from 'react';
import { taskBoardMessages } from '../i18n';

export interface IssueCommentComposerProps {
  readonly submitting?: boolean;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly assignedAgentName?: string;
  readonly onSubmit: (content: string) => Promise<void> | void;
}

export const IssueCommentComposer = memo(function IssueCommentComposer({
  submitting = false,
  disabled = false,
  placeholder,
  assignedAgentName,
  onSubmit,
}: IssueCommentComposerProps) {
  const t = useTranslator(taskBoardMessages);
  const [draft, setDraft] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const trimmed = draft.trim();
  const canSend = Boolean(trimmed) && !submitting && !disabled;

  const handleDraftChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.target.value);
  });

  const handleMentionAgent = usePersistCallback(() => {
    if (!assignedAgentName) {
      return;
    }
    const token = `@${assignedAgentName}`;
    setDraft((prev) => {
      if (prev.includes(token)) {
        return prev;
      }
      const prefix = prev.length > 0 && !prev.endsWith(' ') ? `${prev} ` : prev;
      return `${prefix}${token} `;
    });
    textareaRef.current?.focus();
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
          ref={textareaRef}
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
        <div className="flex items-center gap-1">
          <Tooltip content={t('attachFile')}>
            <Button size="icon-xs" variant="ghost" aria-label={t('attachFile')} disabled={disabled}>
              <Paperclip size={14} aria-hidden="true" className="text-muted-foreground" />
            </Button>
          </Tooltip>
          {assignedAgentName && (
            <Button
              size="compact"
              variant="subtle"
              shape="pill"
              disabled={disabled || submitting}
              aria-label={t('mentionAgent', { name: assignedAgentName })}
              onClick={handleMentionAgent}
            >
              <AtSign size={12} aria-hidden="true" className="size-3" />
              <span className="max-w-36 truncate">{assignedAgentName}</span>
            </Button>
          )}
        </div>
      }
      submitAction={submitAction}
    />
  );
});
