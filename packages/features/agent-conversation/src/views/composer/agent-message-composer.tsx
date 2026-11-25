import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationComposer, type ConversationComposerProps } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ComposerFeedback } from './composer-feedback';
import {
  resolveComposerPlaceholder,
  resolveComposerSubmitLabel,
  useConversationComposerOptions,
} from './conversation-composer-options';
import { ConversationComposerTray } from './conversation-composer-tray';
import { useConversationReferenceOptions } from './use-conversation-reference-options';
import { useConversationSlashCommands } from './use-conversation-slash-commands';
import { useConversationUsage } from './use-conversation-usage';

interface AgentMessageComposerProps {
  readonly id: string;
  readonly readOnly?: boolean;
  readonly blockedReason?: string;
  readonly editorRef?: ConversationComposerProps['editorRef'];
  readonly accessory?: ConversationComposerProps['accessory'];
}

export const AgentMessageComposer = observer(function AgentMessageComposer({
  id,
  readOnly = false,
  blockedReason,
  editorRef: externalEditorRef,
  accessory,
}: AgentMessageComposerProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const localEditorRef = useRef<HTMLTextAreaElement>(null);
  const editorRef = externalEditorRef ?? localEditorRef;
  const { text, quote, attachmentList, pathEntries, settingsError, draftError } =
    service.composer(id);
  const draft = service.draft(id);
  const conversation = service.conversation(id);
  const activeTurnId = conversation?.turnIds.at(-1);
  const activeTurn = activeTurnId ? conversation?.turns.get(activeTurnId) : undefined;
  const running = activeTurn?.turn.status === 'running';
  const creating = draft?.creating ?? false;

  const usage = useConversationUsage(id);
  const referenceOptions = useConversationReferenceOptions(id, service.list, service.workspace(id));
  const { commands, onCommandSelect } = useConversationSlashCommands(service, id);
  const selectReference = usePersistCallback(
    ({
      text: nextText,
      ...selection
    }: Parameters<NonNullable<ConversationComposerProps['onReferenceSelect']>>[0]) => {
      if (selection.id.startsWith('file:') || selection.id.startsWith('skill:')) {
        service.setText(id, nextText);
        return;
      }
      service.insertReference(id, nextText, { kind: 'session', ...selection });
    },
  );
  const updateText = usePersistCallback((value: string) => service.setText(id, value));
  const addFiles = usePersistCallback((files: readonly File[]) => service.addFiles(id, files));
  const foldPaste = usePersistCallback((value: string) => service.foldPastedText(id, value));
  const restorePaste = usePersistCallback(async (key: string) => {
    if (await service.restorePastedText(id, key)) {
      editorRef.current?.focus();
    }
  });
  const removeAttachment = usePersistCallback((key: string) => service.removeAttachment(id, key));
  const removeQuote = usePersistCallback(() => {
    service.setQuote(id);
    editorRef.current?.focus();
  });
  const send = usePersistCallback(() => service.send(id));
  const steer = usePersistCallback(() => service.send(id, 'steer'));
  const stop = usePersistCallback(() => service.interrupt(id));
  const { model, modelError, retryModels, providerName } = useConversationComposerOptions(
    service,
    id,
  );
  const canSend = !readOnly && !blockedReason && service.canSend(id);
  const stopping = Boolean(activeTurn?.stopping || conversation?.queue.prioritySubmissionId);
  const submitLabel = resolveComposerSubmitLabel(draft, t);
  const submitStatus = creating ? 'pending' : canSend ? 'ready' : 'disabled';
  const sendingAction = useMemo<ConversationComposerProps['submitAction']>(
    () => ({
      label: submitLabel,
      status: submitStatus,
      disabledReason: blockedReason,
      onActivate: send,
    }),
    [blockedReason, submitLabel, submitStatus],
  );
  const queueAction = useMemo<ConversationComposerProps['secondaryAction']>(
    () => ({ label: t('queueSend'), status: 'ready', intent: 'send', onActivate: send }),
    [t],
  );
  const stopAction = useMemo<ConversationComposerProps['submitAction']>(
    () => ({
      label: t('stop'),
      status: stopping ? 'pending' : 'ready',
      intent: 'stop',
      onActivate: stop,
    }),
    [stopping, t],
  );

  const attachmentItems = useMemo<ConversationComposerProps['attachments']>(
    () => [
      ...attachmentList.map((item) => ({
        id: item.key,
        foldedPaste: item.foldedPaste,
        name:
          item.status === 'uploading' ? t('uploadingAttachment', { name: item.name }) : item.name,
        mimeType: item.mimeType,
        sizeBytes: item.size,
        previewText: item.previewText,
        charCount: item.charCount,
        previewUrl: item.previewUrl,
        duration: item.duration,
      })),
      ...pathEntries.map(([key, path]) => ({ id: key, name: path.path })),
    ],
    [attachmentList, pathEntries, t],
  );
  const error =
    draft?.error ??
    activeTurn?.stopError ??
    conversation?.commandError ??
    settingsError ??
    draftError ??
    attachmentList.find((attachment) => attachment.error)?.error;

  const editorReadOnly =
    readOnly || creating || draft?.uncertain === true || Boolean(draft?.conversationId);
  const hasConversationContent = Boolean(
    conversation &&
      (conversation.orderedTurnIds.length > 0 ||
        conversation.turnIds.length > 0 ||
        conversation.pending.size > 0),
  );
  const showSteer = running && canSend;
  const hasFeedback = Boolean(error || modelError || showSteer);
  const placeholder = resolveComposerPlaceholder(readOnly, Boolean(draft), t);

  return (
    <ConversationComposer
      label={t('composeMessageLabel')}
      editorRef={editorRef}
      placeholder={placeholder}
      value={draft?.firstText ?? text}
      onValueChange={updateText}
      references={referenceOptions}
      onReferenceSelect={selectReference}
      commands={commands}
      onCommandSelect={onCommandSelect}
      readOnly={editorReadOnly}
      submitAction={running ? stopAction : sendingAction}
      secondaryAction={showSteer ? queueAction : undefined}
      attachments={attachmentItems}
      quote={quote}
      quoteSource={providerName}
      onRemoveQuote={removeQuote}
      onFilesAdded={addFiles}
      onRemoveAttachment={removeAttachment}
      onFoldPaste={foldPaste}
      onRestorePaste={restorePaste}
      model={model}
      usage={usage}
      header={
        hasConversationContent ? undefined : (
          <ConversationComposerTray id={id} disabled={readOnly} />
        )
      }
      accessory={accessory}
      feedback={
        hasFeedback ? (
          <ComposerFeedback
            error={error}
            uncertain={draft?.uncertain}
            modelError={Boolean(modelError)}
            retryModels={retryModels}
            showSteer={showSteer}
            onSteer={steer}
          />
        ) : undefined
      }
    />
  );
});
