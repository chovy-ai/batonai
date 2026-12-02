import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type ComposerEditorHandle,
  ConversationComposer,
  type ConversationComposerProps,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef } from 'react';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { SessionPendingInteractions } from '../interaction/session-pending-interactions';
import { useSessionComposerActions } from './use-session-composer-actions';

export const SessionComposer = observer(function SessionComposer({
  sessionKey,
  readOnly = false,
  presentation,
  onSubmit,
}: {
  readonly onSubmit?: (intent: 'send' | 'steer') => void;
  readonly sessionKey: string;
  readonly readOnly?: boolean;
  readonly presentation?: Partial<ConversationComposerProps>;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService),
    model = service.composer(sessionKey),
    session = service.session(sessionKey);
  const fallbackEditorRef = useRef<ComposerEditorHandle>(null);
  const editorRef = presentation?.editorRef ?? fallbackEditorRef;
  const preferences = service.composerPreferences;
  const availability = service.composerAvailability(sessionKey);
  const { turnId, queueEditIssue } = availability;
  const focusEditor = usePersistCallback(() => editorRef.current?.focus({ preventScroll: true }));
  const restoreQuestionFocus = usePersistCallback(() => {
    const editor = editorRef.current?.element;
    requestAnimationFrame(() => {
      if (
        editor?.isConnected &&
        editorRef.current?.element === editor &&
        document.activeElement === document.body
      ) {
        focusEditor();
      }
    });
  });
  const change = usePersistCallback((text: string) => service.setComposerText(sessionKey, text));
  const getPromptHistory = usePersistCallback(() => service.getComposerPromptHistory(sessionKey));
  const removeQuote = usePersistCallback(() => {
    service.setComposerQuote(sessionKey);
    focusEditor();
  });
  const files = usePersistCallback((files: readonly File[]) =>
    service.addComposerFiles(sessionKey, files),
  );
  const remove = usePersistCallback((id: string) =>
    service.removeComposerAttachment(sessionKey, id),
  );
  const retry = usePersistCallback((id: string) => {
    service.retryComposerAttachment(sessionKey, id);
    focusEditor();
  });
  const fold = usePersistCallback((text: string) => service.foldComposerPaste(sessionKey, text));
  const restore = usePersistCallback((id: string) => {
    void service.restoreComposerPaste(sessionKey, id);
  });
  const submit = usePersistCallback(async (intent: 'send' | 'steer') => {
    if (readOnly) {
      return;
    }
    const editor = editorRef.current?.element;
    if (model.queueEdit) {
      await service.submitComposer(sessionKey);
    } else if (onSubmit) {
      onSubmit(intent);
    } else {
      service.submitComposer(sessionKey, intent);
    }
    if (
      editor &&
      editorRef.current?.element === editor &&
      (document.activeElement === document.body ||
        editor.closest('fieldset')?.contains(document.activeElement))
    ) {
      focusEditor();
    }
  });
  const send = usePersistCallback(() => void submit('send'));
  const steer = usePersistCallback(() => void submit('steer'));
  const stop = usePersistCallback(() => {
    if (turnId) {
      service.interrupt(sessionKey, turnId);
    }
  });
  const cancel = usePersistCallback(() => {
    if (service.cancelComposerQueueEdit(sessionKey)) {
      focusEditor();
    }
  });
  const editLatest = usePersistCallback(async () => {
    if (await service.editLatestQueued(sessionKey)) {
      focusEditor();
    }
  });
  const attachments = useMemo(
    () => [
      ...model.attachmentList.map((a) => ({
        id: a.key,
        name: a.status === 'uploading' ? t('uploadingAttachment', { name: a.name }) : a.name,
        mimeType: a.mimeType,
        sizeBytes: a.size,
        foldedPaste: a.foldedPaste,
        previewText: a.previewText,
        charCount: a.charCount,
        previewUrl: a.previewUrl,
        duration: a.duration,
        uploadFailed: a.status === 'error',
      })),
      ...model.pathEntries.map(([id, path]) => ({ id, name: path.path })),
    ],
    [model.attachmentList, model.pathEntries, t],
  );
  const actions = useSessionComposerActions({
    availability,
    readOnly,
    creating: presentation?.submitAction?.status === 'pending',
    editing: Boolean(model.queueEdit),
    saving: model.savingQueueEdit,
    preferQueue: preferences.runningAction === 'queue',
    disabledReason: presentation?.submitAction?.disabledReason,
    send,
    steer,
    stop,
  });
  const editing = useMemo<ConversationComposerProps['editing']>(
    () =>
      model.queueEdit
        ? {
            label: t('composerEditing'),
            cancelLabel: t('composerCancel'),
            onCancel: cancel,
            disabled: readOnly || model.savingQueueEdit,
          }
        : undefined,
    [model.queueEdit, model.savingQueueEdit, readOnly, t],
  );
  const { composerControls: Controls, composerTray: Tray } = service.slots(sessionKey);
  const error =
    model.draftError?.message ??
    model.attachmentList.find((a) => a.error)?.error?.message ??
    (queueEditIssue && t(queueEditIssue === 'gone' ? 'queueEditGone' : 'queueEditChanged')) ??
    (turnId ? session?.turns.get(turnId)?.stopError?.message : undefined) ??
    session?.commandError?.message;
  return (
    <div className="grid min-w-0 gap-2">
      <SessionPendingInteractions
        sessionKey={sessionKey}
        readOnly={readOnly}
        onDismissFocus={restoreQuestionFocus}
      />
      <ConversationComposer
        key={sessionKey}
        label={t('composeMessageLabel')}
        placeholder={t('composerPlaceholder')}
        {...presentation}
        editorRef={editorRef}
        value={model.text}
        onValueChange={change}
        getPromptHistory={getPromptHistory}
        readOnly={readOnly || model.savingQueueEdit || model.queueEdit?.saved}
        {...actions}
        onEditLatestQueued={availability.canEditLatest ? editLatest : undefined}
        sendShortcut={preferences.sendShortcut}
        attachments={attachments}
        quote={presentation?.quote ?? model.quote}
        onRemoveQuote={presentation?.onRemoveQuote ?? (model.quote ? removeQuote : undefined)}
        onFilesAdded={files}
        onRetryAttachment={retry}
        onRemoveAttachment={remove}
        onFoldPaste={fold}
        onRestorePaste={restore}
        editing={editing}
        commands={model.queueEdit ? undefined : presentation?.commands}
        header={Tray ? <Tray sessionKey={sessionKey} /> : presentation?.header}
        accessory={Controls ? <Controls sessionKey={sessionKey} /> : presentation?.accessory}
        feedback={
          error ? (
            <p role="alert" className="text-caption text-destructive">
              {error}
            </p>
          ) : (
            presentation?.feedback
          )
        }
      />
    </div>
  );
});
