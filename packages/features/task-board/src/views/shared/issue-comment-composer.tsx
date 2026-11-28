import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  CommentTriggerChips,
  type ComposerAction,
  MessageComposer,
  Textarea,
  Tooltip,
} from '@batonai/ui/components';
import { AtSign, Paperclip } from '@batonai/ui/icons';
import { type ChangeEvent, memo, useMemo, useRef, useState } from 'react';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from './agent-provider-icon';

export interface IssueCommentComposerProps {
  readonly size?: 'sm' | 'md';
  readonly submitting?: boolean;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly assignedAgentName?: string;
  readonly assignedAgentProvider?: string;
  readonly running?: boolean;
  readonly onSubmit: (content: string) => Promise<void> | void;
}

export const IssueCommentComposer = memo(function IssueCommentComposer({
  size = 'sm',
  submitting = false,
  disabled = false,
  placeholder,
  assignedAgentName,
  assignedAgentProvider,
  running = false,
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
      commentSize={size}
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
        assignedAgentName && (
          <CommentTriggerChips
            label={running ? t('addToCurrentRun') : t('wakeAgent', { name: assignedAgentName })}
            icon={<AgentProviderIcon provider={assignedAgentProvider} size={13} />}
          />
        )
      }
      endTools={
        <div className="flex items-center gap-0.5">
          <Tooltip content={t('attachFile')}>
            <Button size="icon-xs" variant="subtle" aria-label={t('attachFile')} disabled>
              <Paperclip size={16} aria-hidden="true" className="size-4" />
            </Button>
          </Tooltip>
          <Button
            size="icon-xs"
            variant="subtle"
            disabled={disabled || submitting || !assignedAgentName}
            aria-label={t('mentionAgent', { name: assignedAgentName ?? '' })}
            onClick={handleMentionAgent}
          >
            <AtSign size={16} aria-hidden="true" className="size-4" />
          </Button>
        </div>
      }
      submitAction={submitAction}
    />
  );
});
