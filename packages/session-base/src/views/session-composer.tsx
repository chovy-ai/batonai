import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ComposerAttachButton,
  type ComposerAttachmentItem,
  ComposerAttachments,
  ComposerEditor,
  ComposerShell,
  ComposerTriggerMenu,
} from '@batonai/ui/components';
import { ArrowUp, Square } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useMemo } from 'react';
import { ISessionBaseService } from '../session-base/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';
import { useComposerTriggers } from './use-composer-triggers';

export interface SessionComposerSubmitPayload {
  readonly text: string;
  readonly files: readonly { fileId: string; name: string; mimeType: string; size: number }[];
  readonly paths: readonly { path: string; kind: 'file' | 'directory' }[];
}

export interface SessionComposerProps {
  readonly sessionKey: string;
  readonly leadingControls?: ReactNode;
  readonly trailingControls?: ReactNode;
  readonly contextStrip?: ReactNode;
  readonly onSubmitOverride?: (payload: SessionComposerSubmitPayload) => void;
  readonly placeholder?: string;
  readonly cwd?: string;
}

export const SessionComposer = observer(function SessionComposer({
  sessionKey,
  leadingControls,
  trailingControls,
  contextStrip,
  onSubmitOverride,
  placeholder,
  cwd,
}: SessionComposerProps) {
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);
  const model = sessionBase.session(sessionKey);
  const { trigger, setTrigger, options, activeIndex, handleSelectOption, handleNavigate } =
    useComposerTriggers(sessionBase, sessionKey, t('compactCommandDesc'), t('clearCommandDesc'));

  const handleChange = usePersistCallback((text: string) =>
    sessionBase.setDraftText(sessionKey, text),
  );

  const handleSubmit = usePersistCallback(() => {
    const current = sessionBase.session(sessionKey);
    if (onSubmitOverride && current) {
      onSubmitOverride({
        text: current.draftText,
        files: [...current.attachments],
        paths: [...current.paths],
      });
      return;
    }
    void sessionBase.send(sessionKey);
  });

  const handlePasteLargeText = usePersistCallback((text: string) => {
    void sessionBase.addPastedText(sessionKey, text);
  });
  const handleSelectFiles = usePersistCallback((files: readonly File[]) => {
    for (const file of files) {
      void sessionBase.addFile(sessionKey, file);
    }
  });
  const handleInterrupt = usePersistCallback(() => void sessionBase.interrupt(sessionKey));
  const handleCancelEdit = usePersistCallback(() => sessionBase.cancelEditSubmission(sessionKey));

  const handleRemoveAttachment = usePersistCallback(
    (id: string, kind: ComposerAttachmentItem['kind']) => {
      if (kind === 'path' || kind === 'directory') {
        sessionBase.removePath(sessionKey, id);
      } else {
        sessionBase.removeAttachment(sessionKey, id);
      }
    },
  );

  const attachmentItems = useMemo<readonly ComposerAttachmentItem[]>(() => {
    if (!model) {
      return [];
    }
    const files: ComposerAttachmentItem[] = model.attachments.map((file) => ({
      id: file.fileId,
      name: file.name,
      kind: model.pastedFileIds.includes(file.fileId)
        ? 'pasted'
        : file.mimeType.startsWith('image/')
          ? 'image'
          : 'file',
      previewUrl: file.mimeType.startsWith('image/') ? sessionBase.fileUrl(file.fileId) : undefined,
    }));
    const paths: ComposerAttachmentItem[] = model.paths.map((item) => ({
      id: item.path,
      name: item.path,
      kind: item.kind === 'directory' ? 'directory' : 'path',
    }));
    return [...files, ...paths];
  }, [model, model?.attachments, model?.paths, model?.pastedFileIds, sessionBase]);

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
            <Button variant="ghost" size="xs" onClick={handleCancelEdit}>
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
        <ComposerAttachments
          items={attachmentItems}
          removeLabel={t('removeAttachment')}
          onRemove={handleRemoveAttachment}
        />
      }
      editor={
        <ComposerEditor
          value={model.draftText}
          placeholder={placeholder ?? t('composerPlaceholder')}
          triggerMenuOpen={trigger !== undefined && options.length > 0}
          onChange={handleChange}
          onSubmit={handleSubmit}
          onTriggerChange={setTrigger}
          onTriggerNavigate={handleNavigate}
          onPasteLargeText={handlePasteLargeText}
          onPasteFiles={handleSelectFiles}
        />
      }
      leadingActions={
        <ComposerAttachButton label={t('attachFile')} onSelectFiles={handleSelectFiles} />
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
                onClick={handleInterrupt}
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
                onClick={handleSubmit}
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
