import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationComposer, type ConversationComposerProps } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { SessionPendingApprovals } from '../interaction/session-pending-approvals';
export const SessionComposer = observer(function SessionComposer({
  sessionKey,
  readOnly = false,
  presentation,
  onSubmit,
}: {
  readonly onSubmit?: () => void;
  readonly sessionKey: string;
  readonly readOnly?: boolean;
  readonly presentation?: Partial<ConversationComposerProps>;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService),
    model = service.composer(sessionKey),
    session = service.session(sessionKey);
  const turnId = session?.turnIds.at(-1),
    turn = turnId ? session?.turns.get(turnId) : undefined;
  const running = turn?.turn.status === 'running';
  const ready = !readOnly && service.canSendComposer(sessionKey);
  const change = usePersistCallback((text: string) => service.setComposerText(sessionKey, text));
  const files = usePersistCallback((files: readonly File[]) =>
    service.addComposerFiles(sessionKey, files),
  );
  const remove = usePersistCallback((id: string) =>
    service.removeComposerAttachment(sessionKey, id),
  );
  const fold = usePersistCallback((text: string) => service.foldComposerPaste(sessionKey, text));
  const restore = usePersistCallback((id: string) => {
    void service.restoreComposerPaste(sessionKey, id);
  });
  const send = usePersistCallback(() => {
    if (onSubmit) {
      onSubmit();
    } else {
      service.submitComposer(sessionKey);
    }
  });
  const stop = usePersistCallback(() => service.interrupt(sessionKey));
  const steer = usePersistCallback(() => service.submitComposer(sessionKey, 'steer'));
  const cancel = usePersistCallback(() => service.cancelComposerQueueEdit(sessionKey));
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
      })),
      ...model.pathEntries.map(([id, path]) => ({ id, name: path.path })),
    ],
    [model.attachmentList, model.pathEntries, t],
  );
  const actionLabel = running
    ? t('composerStop')
    : model.queueEdit
      ? t('composerSave')
      : t('composerSend');
  const actionIntent = running ? 'stop' : model.queueEdit ? 'save' : 'send';
  const submitAction = useMemo<ConversationComposerProps['submitAction']>(
    () => ({
      label: actionLabel,
      intent: actionIntent,
      status: readOnly
        ? 'disabled'
        : (running ? turn?.stopping : model.savingQueueEdit)
          ? 'pending'
          : running || ready
            ? 'ready'
            : 'disabled',
      onActivate: running ? stop : send,
    }),
    [readOnly, running, ready, actionLabel, actionIntent, model.savingQueueEdit, turn?.stopping],
  );
  const secondaryAction = useMemo<ConversationComposerProps['secondaryAction']>(
    () =>
      running
        ? {
            label: t('composerQueue'),
            status: ready ? 'ready' : 'disabled',
            intent: 'send',
            onActivate: send,
          }
        : undefined,
    [running, ready, t],
  );
  // While a turn runs, Mod+Enter steers it; queueing stays on the button.
  const canSteer = running && ready && !model.queueEdit && Boolean(session?.capabilities.steer);
  const shortcutAction = useMemo<ConversationComposerProps['shortcutAction']>(
    () =>
      canSteer
        ? { label: t('composerSteer'), status: 'ready', intent: 'send', onActivate: steer }
        : undefined,
    [canSteer, t],
  );
  const editing = useMemo<ConversationComposerProps['editing']>(
    () =>
      model.queueEdit
        ? { label: t('composerEditing'), cancelLabel: t('composerCancel'), onCancel: cancel }
        : undefined,
    [model.queueEdit, t],
  );
  const Controls = service.slots(sessionKey).composerControls,
    Tray = service.slots(sessionKey).composerTray;
  const error =
    model.draftError?.message ??
    model.attachmentList.find((a) => a.error)?.error?.message ??
    session?.commandError?.message;
  return (
    <div className="grid min-w-0 gap-2">
      <SessionPendingApprovals sessionKey={sessionKey} readOnly={readOnly} />
      <ConversationComposer
        label={t('composeMessageLabel')}
        placeholder={t('composerPlaceholder')}
        {...presentation}
        value={model.text}
        onValueChange={change}
        readOnly={readOnly || model.savingQueueEdit || model.queueEdit?.saved}
        submitAction={submitAction}
        secondaryAction={secondaryAction}
        shortcutAction={shortcutAction}
        attachments={attachments}
        onFilesAdded={files}
        onRemoveAttachment={remove}
        onFoldPaste={fold}
        onRestorePaste={restore}
        editing={editing}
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
