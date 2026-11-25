import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { ConversationComposer, type ConversationComposerProps } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { ComposerFeedback } from './composer-feedback';
import { useConversationComposerOptions } from './conversation-composer-options';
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

function composerPlaceholder(readOnly: boolean, isDraft: boolean): string {
  if (readOnly) {
    return '当前对话不可发送消息';
  }
  return isDraft
    ? '描述你想完成的工作，输入 / 使用技能，@ 引用上下文'
    : '继续对话，输入 / 使用技能，@ 引用上下文';
}

function composerSubmitLabel(conversationId?: string, uncertain?: boolean) {
  if (conversationId) {
    return '重试同步';
  }
  return uncertain ? '核对并继续发送' : '发送';
}

export const AgentMessageComposer = observer(function AgentMessageComposer({
  id,
  readOnly = false,
  blockedReason,
  editorRef: externalEditorRef,
  accessory,
}: AgentMessageComposerProps) {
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
  const { model, permission, modelError, retryModels, providerName } =
    useConversationComposerOptions(service, id);
  const canSend = !readOnly && !blockedReason && service.canSend(id);
  const stopping = Boolean(activeTurn?.stopping || conversation?.queue.prioritySubmissionId);
  const sendingAction = useMemo<ConversationComposerProps['submitAction']>(
    () => ({
      label: composerSubmitLabel(draft?.conversationId, draft?.uncertain),
      status: creating ? 'pending' : canSend ? 'ready' : 'disabled',
      disabledReason: blockedReason,
      onActivate: send,
    }),
    [blockedReason, canSend, creating, draft?.conversationId, draft?.uncertain],
  );
  const queueAction = useMemo<ConversationComposerProps['secondaryAction']>(
    () => ({ label: '排队发送', status: 'ready', intent: 'send', onActivate: send }),
    [],
  );
  const stopAction = useMemo<ConversationComposerProps['submitAction']>(
    () => ({
      label: '停止',
      status: stopping ? 'pending' : 'ready',
      intent: 'stop',
      onActivate: stop,
    }),
    [stopping],
  );

  const attachmentItems = useMemo<ConversationComposerProps['attachments']>(
    () => [
      ...attachmentList.map(
        ({
          key,
          name,
          mimeType,
          size,
          status,
          foldedPaste,
          previewText,
          charCount,
          previewUrl,
          duration,
        }) => ({
          id: key,
          foldedPaste,
          name: status === 'uploading' ? `${name}（上传中）` : name,
          mimeType,
          sizeBytes: size,
          previewText,
          charCount,
          previewUrl,
          duration,
        }),
      ),
      ...pathEntries.map(([key, path]) => ({ id: key, name: path.path })),
    ],
    [attachmentList, pathEntries],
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
  const hasFeedback = Boolean(error || modelError || (running && canSend));

  return (
    <ConversationComposer
      label="撰写消息"
      editorRef={editorRef}
      placeholder={composerPlaceholder(readOnly, Boolean(draft))}
      value={draft?.firstText ?? text}
      onValueChange={updateText}
      references={referenceOptions}
      onReferenceSelect={selectReference}
      commands={commands}
      onCommandSelect={onCommandSelect}
      readOnly={editorReadOnly}
      submitAction={running ? stopAction : sendingAction}
      secondaryAction={running && canSend ? queueAction : undefined}
      attachments={attachmentItems}
      quote={quote}
      quoteSource={providerName}
      onRemoveQuote={removeQuote}
      onFilesAdded={addFiles}
      onRemoveAttachment={removeAttachment}
      onFoldPaste={foldPaste}
      onRestorePaste={restorePaste}
      model={model}
      permission={permission}
      usage={draft ? undefined : usage}
      header={<ConversationComposerTray id={id} disabled={readOnly} />}
      accessory={accessory}
      feedback={
        hasFeedback ? (
          <ComposerFeedback
            error={error}
            uncertain={draft?.uncertain}
            modelError={Boolean(modelError)}
            retryModels={retryModels}
            showSteer={running && canSend}
            onSteer={steer}
          />
        ) : undefined
      }
    />
  );
});
