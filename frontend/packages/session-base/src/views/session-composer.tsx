import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import {
  type AssistantCitation,
  type AssistantCitationSourceAnchor,
  ComposerAttachButton,
  ComposerAttachments,
  ComposerEditor,
  ComposerShell,
  ComposerTriggerMenu,
  type ImageLightboxItem,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useId, useMemo } from 'react';
import { ISessionBaseService } from '../session-base/contract/session-base.interface';
import { ISessionComposerService } from '../session-composer/contract/session-composer.interface';
import { sessionBaseMessages } from './session-base-i18n';
import { SessionComposerCitationChip } from './session-composer-citation-chip';
import { findDockedInteraction, toInteractionEntry } from './session-entry-helpers';
import { SessionInteractionCard } from './session-interaction-card';
import { useComposerTriggers } from './use-composer-triggers';
import {
  buildComposerBanners,
  buildComposerLabels,
  buildComposerPrimaryActions,
  buildComposerTriggerMenuProps,
  type SessionComposerPreferences,
  type SessionComposerSubmitPayload,
  useSessionComposerActions,
} from './use-session-composer-actions';

export type { SessionComposerPreferences, SessionComposerSubmitPayload };

export interface SessionComposerProps {
  /** The composer's key; for a live session, the session's key. */
  readonly composerKey: string;
  readonly leadingControls?: ReactNode;
  readonly trailingControls?: ReactNode;
  readonly contextStrip?: ReactNode;
  readonly attachedDrawers?: ReactNode;
  readonly composerPreferences?: SessionComposerPreferences;
  readonly citationAnchor?: {
    readonly citationId: string;
    readonly anchor: AssistantCitationSourceAnchor;
  };
  readonly onJumpToCitation?: (citation: AssistantCitation) => void;
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
  readonly onPreviewGallery?: (images: readonly ImageLightboxItem[], index: number) => void;
  readonly onSubmitOverride?: (payload: SessionComposerSubmitPayload) => void;
  readonly placeholder?: string;
  readonly cwd?: string;
}

const DEFAULT_PREFERENCES: SessionComposerPreferences = {
  sendShortcut: 'enter',
  runningAction: 'steer',
};

export const SessionComposer = observer(function SessionComposer({
  composerKey,
  leadingControls,
  trailingControls,
  contextStrip,
  attachedDrawers,
  composerPreferences = DEFAULT_PREFERENCES,
  citationAnchor,
  onJumpToCitation,
  onPreviewImage,
  onPreviewGallery,
  onSubmitOverride,
  placeholder,
  cwd,
}: SessionComposerProps) {
  const sessionBase = useService(ISessionBaseService);
  const composers = useService(ISessionComposerService);
  const t = useTranslator(sessionBaseMessages);
  const model = composers.composer(composerKey);
  const session = sessionBase.session(composerKey);
  const labels = useMemo(() => buildComposerLabels(t as unknown as (key: never) => string), [t]);

  const suggestionListId = useId();
  const triggers = useComposerTriggers(composerKey, labels.trigger);
  const actions = useSessionComposerActions(
    composerKey,
    model,
    onSubmitOverride,
    composerPreferences.runningAction,
    onPreviewImage,
    onPreviewGallery,
  );
  const docked = findDockedInteraction(session);
  const dockedEntry = useMemo(() => toInteractionEntry(docked), [docked]);

  if (!model) {
    return null;
  }

  const { editBanner, quoteBanner } = buildComposerBanners(
    model,
    { editing: t('editingQueueBanner'), cancelEdit: t('cancelEdit'), clearQuote: t('clearQuote') },
    actions,
  );
  const dockedInteraction = dockedEntry ? (
    <SessionInteractionCard sessionKey={composerKey} presentation="composer" entry={dockedEntry} />
  ) : undefined;
  const primaryActions = trailingControls
    ? undefined
    : buildComposerPrimaryActions(
        model,
        session,
        composerPreferences.runningAction,
        labels.primary,
        actions,
      );
  const activeSuggestionId =
    triggers.trigger && triggers.options.length > 0 && triggers.activeIndex >= 0
      ? `${suggestionListId}-option-${triggers.activeIndex}`
      : undefined;
  const triggerMenuProps = buildComposerTriggerMenuProps(suggestionListId, triggers, labels.menu);

  return (
    <ComposerShell
      cwd={cwd ?? session?.cwd}
      contextStrip={contextStrip}
      attachedDrawers={attachedDrawers}
      onDropFiles={actions.handleSelectFiles}
      editBanner={editBanner}
      quoteBanner={quoteBanner}
      dockedInteraction={dockedInteraction}
      triggerMenu={<ComposerTriggerMenu {...triggerMenuProps} />}
      attachments={
        <>
          {model.citations.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
              {model.citations.map((citation) => (
                <SessionComposerCitationChip
                  key={citation.id}
                  composerKey={composerKey}
                  citation={citation}
                  commentOpen={model.editingCitationId === citation.id}
                  sourceAnchor={
                    citationAnchor?.citationId === citation.id ? citationAnchor.anchor : undefined
                  }
                  editLabel={citation.comment ? t('editCitationComment') : t('addCitationComment')}
                  removeLabel={t('removeCitation')}
                  onJumpToSource={onJumpToCitation}
                  onSubmit={actions.handleSubmit}
                />
              ))}
            </div>
          ) : null}
          <ComposerAttachments
            items={actions.attachmentItems}
            removeLabel={t('removeAttachment')}
            retryLabel={t('retryUpload')}
            onRemove={actions.handleRemoveAttachment}
            onPreviewImage={
              onPreviewGallery || onPreviewImage ? actions.handlePreviewAttachmentImage : undefined
            }
            onRetryUpload={actions.handleRetryUpload}
          />
        </>
      }
      editor={
        <ComposerEditor
          value={model.draftText}
          placeholder={placeholder ?? t('composerPlaceholder')}
          sendShortcut={composerPreferences.sendShortcut}
          isEditing={Boolean(model.editingSubmissionId)}
          skillNames={triggers.knownSkillNames}
          triggerMenuOpen={
            triggers.trigger !== undefined && (triggers.options.length > 0 || triggers.loading)
          }
          suggestionListId={suggestionListId}
          activeSuggestionId={activeSuggestionId}
          onChange={actions.handleChange}
          onSubmit={actions.handleSubmit}
          onAlternateSubmit={session?.isRunning ? actions.handleAlternateSubmit : undefined}
          onRecallLatest={actions.handleRecallLatest}
          onCancelEdit={actions.handleCancelEdit}
          onTriggerChange={triggers.setTrigger}
          onTriggerNavigate={triggers.handleNavigate}
          onPasteLargeText={actions.handlePasteLargeText}
          onPasteFiles={actions.handleSelectFiles}
        />
      }
      leadingActions={
        <>
          <ComposerAttachButton label={t('attachFile')} onSelectFiles={actions.handleSelectFiles} />
          {leadingControls}
        </>
      }
      trailingActions={trailingControls}
      primaryActions={primaryActions}
    />
  );
});
