import { useService } from '@batonai/bedrock/di/react';
import { SessionComposer } from '@batonai/session-base/views';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ComposerEditorHandle } from '@batonai/ui/components';
import { ConversationComposer, type ConversationComposerProps } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ComposerFeedback } from './composer-feedback';
import {
  resolveComposerPlaceholder,
  resolveComposerSecondaryAction,
  resolveComposerSubmitLabel,
  resolveComposerSubmitStatus,
  useConversationComposerOptions,
} from './conversation-composer-options';
import { ConversationComposerTray } from './conversation-composer-tray';
import { useComposerAttachments } from './use-composer-attachments';
import { useComposerReferenceMenu } from './use-composer-reference-menu';
import { useConversationQueueEdit } from './use-conversation-queue-edit';
import { useConversationSlashCommands } from './use-conversation-slash-commands';
import { useConversationUsage } from './use-conversation-usage';

interface AgentMessageComposerProps {
  readonly id: string;
  readonly readOnly?: boolean;
  readonly blockedReason?: string;
  readonly editorRef?: ConversationComposerProps['editorRef'];
  readonly accessory?: ConversationComposerProps['accessory'];
  readonly onJumpToQuote?: ConversationComposerProps['onJumpToQuote'];
}
export const AgentMessageComposer = observer(function AgentMessageComposer({
  id,
  readOnly = false,
  blockedReason,
  editorRef: externalEditorRef,
  accessory,
  onJumpToQuote,
}: AgentMessageComposerProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const localEditorRef = useRef<ComposerEditorHandle>(null);
  const editorRef = externalEditorRef ?? localEditorRef;
  const {
    text,
    quote,
    attachmentList,
    pathEntries,
    settingsError,
    draftError,
    queueEdit,
    savingQueueEdit,
  } = service.composer(id);
  const draft = service.draft(id);
  const conversation = service.session(id);
  const activeTurnId = conversation?.turnIds.at(-1);
  const activeTurn = activeTurnId ? conversation?.turns.get(activeTurnId) : undefined;
  const running = activeTurn?.turn.status === 'running';
  const usage = useConversationUsage(id);
  const { referenceOptions, selectReference } = useComposerReferenceMenu(id);
  const { commands, onCommandSelect } = useConversationSlashCommands(service, id);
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
  const editing = useConversationQueueEdit(id);
  const { model, modelError, retryModels, providerName } = useConversationComposerOptions(
    service,
    id,
  );
  const canSend = !readOnly && !blockedReason && service.canSend(id);
  const stopping = Boolean(activeTurn?.stopping || conversation?.queue.prioritySubmissionId);
  const submitLabel = queueEdit ? t('queueEditSave') : resolveComposerSubmitLabel(draft, t);
  const submitStatus = resolveComposerSubmitStatus(
    Boolean(draft?.creating || savingQueueEdit),
    canSend,
  );
  const sendingAction = useMemo<ConversationComposerProps['submitAction']>(
    () => ({
      label: submitLabel,
      intent: queueEdit ? 'save' : 'send',
      status: submitStatus,
      disabledReason: blockedReason,
      onActivate: send,
    }),
    [blockedReason, submitLabel, submitStatus, queueEdit],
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
  const attachmentItems = useComposerAttachments(attachmentList, pathEntries);
  const error =
    draft?.error ??
    activeTurn?.stopError ??
    conversation?.commandError ??
    settingsError ??
    draftError ??
    attachmentList.find((attachment) => attachment.error)?.error;
  const editorReadOnly =
    readOnly ||
    draft?.creating ||
    savingQueueEdit ||
    Boolean(queueEdit?.saved) ||
    draft?.uncertain === true ||
    Boolean(draft?.conversationId);
  const showSteer = running && canSend && !queueEdit;
  const hasFeedback = Boolean(error || modelError || showSteer);
  const placeholder = resolveComposerPlaceholder(readOnly, Boolean(draft), t);
  const presentation = (
    <ConversationComposer
      label={t('composeMessageLabel')}
      editing={editing}
      editorRef={editorRef}
      placeholder={running ? t('runningComposerPlaceholder') : placeholder}
      value={draft?.firstText ?? text}
      onValueChange={updateText}
      references={referenceOptions}
      onReferenceSelect={selectReference}
      commands={queueEdit ? undefined : commands}
      onCommandSelect={onCommandSelect}
      readOnly={editorReadOnly}
      submitAction={running ? stopAction : sendingAction}
      secondaryAction={resolveComposerSecondaryAction(
        running,
        Boolean(queueEdit),
        showSteer,
        sendingAction,
        queueAction,
      )}
      attachments={attachmentItems}
      quote={quote}
      quoteSource={providerName}
      onRemoveQuote={removeQuote}
      onJumpToQuote={onJumpToQuote}
      onFilesAdded={addFiles}
      onRemoveAttachment={removeAttachment}
      onFoldPaste={foldPaste}
      onRestorePaste={restorePaste}
      model={model}
      usage={usage}
      header={draft ? <ConversationComposerTray id={id} disabled={readOnly} /> : undefined}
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
  return draft ? (
    presentation
  ) : (
    <SessionComposer
      sessionKey={`conversation:${id}`}
      readOnly={readOnly || Boolean(blockedReason)}
      presentation={presentation.props}
    />
  );
});
