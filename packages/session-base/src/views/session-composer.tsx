import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import {
  type AssistantCitation,
  type AssistantCitationSourceAnchor,
  Button,
  ComposerAttachButton,
  ComposerAttachments,
  ComposerEditor,
  ComposerShell,
  ComposerTriggerMenu,
} from '@batonai/ui/components';
import { ArrowUp, Square, X } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { ISessionBaseService } from '../session-base/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';
import { SessionComposerCitationChip } from './session-composer-citation-chip';
import { useComposerTriggers } from './use-composer-triggers';
import {
  type SessionComposerSubmitPayload,
  useSessionComposerActions,
} from './use-session-composer-actions';

export type { SessionComposerSubmitPayload };

export interface SessionComposerProps {
  readonly sessionKey: string;
  readonly leadingControls?: ReactNode;
  readonly trailingControls?: ReactNode;
  readonly contextStrip?: ReactNode;
  readonly citationAnchor?: {
    readonly citationId: string;
    readonly anchor: AssistantCitationSourceAnchor;
  };
  readonly onJumpToCitation?: (citation: AssistantCitation) => void;
  readonly onSubmitOverride?: (payload: SessionComposerSubmitPayload) => void;
  readonly placeholder?: string;
  readonly cwd?: string;
}

export const SessionComposer = observer(function SessionComposer({
  sessionKey,
  leadingControls,
  trailingControls,
  contextStrip,
  citationAnchor,
  onJumpToCitation,
  onSubmitOverride,
  placeholder,
  cwd,
}: SessionComposerProps) {
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);
  const model = sessionBase.session(sessionKey);
  const { trigger, setTrigger, options, activeIndex, handleSelectOption, handleNavigate } =
    useComposerTriggers(sessionBase, sessionKey, t('compactCommandDesc'), t('clearCommandDesc'));
  const actions = useSessionComposerActions(sessionBase, sessionKey, model, onSubmitOverride);

  if (!model) {
    return null;
  }

  return (
    <ComposerShell
      cwd={cwd ?? model.cwd}
      contextStrip={contextStrip}
      banner={
        model.editingSubmissionId ? (
          <div className="flex items-center justify-between gap-2">
            <span>{t('editingQueueBanner')}</span>
            <Button variant="ghost" size="xs" onClick={actions.handleCancelEdit}>
              {t('cancelEdit')}
            </Button>
          </div>
        ) : undefined
      }
      triggerMenu={
        <ComposerTriggerMenu
          open={trigger !== undefined}
          items={options}
          activeIndex={activeIndex}
          emptyLabel={t('noSuggestions')}
          onSelect={handleSelectOption}
        />
      }
      attachments={
        <>
          {model.citations.length > 0 || model.quote ? (
            <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
              {model.citations.map((citation) => (
                <SessionComposerCitationChip
                  key={citation.id}
                  sessionKey={sessionKey}
                  citation={citation}
                  commentOpen={model.editingCitationId === citation.id}
                  sourceAnchor={
                    citationAnchor && citationAnchor.citationId === citation.id
                      ? citationAnchor.anchor
                      : undefined
                  }
                  editLabel={citation.comment ? t('editCitationComment') : t('addCitationComment')}
                  removeLabel={t('removeCitation')}
                  onJumpToSource={onJumpToCitation}
                  onSubmit={actions.handleSubmit}
                />
              ))}
              {model.quote && model.citations.length === 0 ? (
                <span className="inline-flex max-w-xs items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                  <span className="truncate">{model.quote}</span>
                  <Button
                    variant="ghost-muted"
                    size="icon-tiny"
                    aria-label={t('clearQuote')}
                    onClick={actions.handleClearQuote}
                  >
                    <X className="size-3" />
                  </Button>
                </span>
              ) : null}
            </div>
          ) : null}
          <ComposerAttachments
            items={actions.attachmentItems}
            removeLabel={t('removeAttachment')}
            onRemove={actions.handleRemoveAttachment}
          />
        </>
      }
      editor={
        <ComposerEditor
          value={model.draftText}
          placeholder={placeholder ?? t('composerPlaceholder')}
          triggerMenuOpen={trigger !== undefined && options.length > 0}
          onChange={actions.handleChange}
          onSubmit={actions.handleSubmit}
          onTriggerChange={setTrigger}
          onTriggerNavigate={handleNavigate}
          onPasteLargeText={actions.handlePasteLargeText}
          onPasteFiles={actions.handleSelectFiles}
        />
      }
      leadingActions={
        <ComposerAttachButton label={t('attachFile')} onSelectFiles={actions.handleSelectFiles} />
      }
      trailingActions={
        trailingControls ?? (
          <>
            {leadingControls}
            {model.isRunning ? (
              <Button
                variant="destructive"
                size="icon-sm"
                aria-label={t('stop')}
                onClick={actions.handleInterrupt}
                className="size-8 rounded-full"
              >
                <Square className="size-3 fill-current" />
              </Button>
            ) : null}
            {!model.isRunning || model.canSend ? (
              <Button
                variant={model.canSend ? 'default' : 'secondary'}
                size="icon-sm"
                disabled={!model.canSend}
                aria-label={t('send')}
                onClick={actions.handleSubmit}
                className={
                  model.canSend
                    ? 'size-8 rounded-full border-transparent bg-message-action text-message-action-foreground shadow-xs hover:bg-message-action-hover'
                    : 'size-8 rounded-full border-transparent bg-foreground/10 text-muted-foreground/60 shadow-none'
                }
              >
                <ArrowUp className="size-4" />
              </Button>
            ) : null}
          </>
        )
      }
    />
  );
});
