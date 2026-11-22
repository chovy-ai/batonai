import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  ConversationComposer,
  type ConversationComposerProps,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useRef } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { useConversationComposerOptions } from './conversation-composer-options';
import { useConversationReferenceOptions } from './use-conversation-reference-options';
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
  const referenceOptions = useConversationReferenceOptions(id, service.list);
  const selectReference = usePersistCallback(
    ({
      text,
      ...selection
    }: Parameters<NonNullable<ConversationComposerProps['onReferenceSelect']>>[0]) =>
      service.insertReference(id, text, { kind: 'session', ...selection }),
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
  const { model, permission, serviceTier, modelError, retryModels, providerName } =
    useConversationComposerOptions(service, id);
  const canSend = !readOnly && !blockedReason && service.canSend(id);
  const stopping = Boolean(activeTurn?.stopping || conversation?.queue.prioritySubmissionId);
  const sendingAction = useMemo<ConversationComposerProps['submitAction']>(
    () => ({
      label: draft?.conversationId ? '重试同步' : draft?.uncertain ? '核对并继续发送' : '发送',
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
      ...attachmentList.map(({ key, name, status, foldedPaste }) => ({
        id: key,
        foldedPaste,
        name: status === 'uploading' ? `${name}（上传中）` : name,
      })),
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

  return (
    <ConversationComposer
      label="撰写消息"
      editorRef={editorRef}
      placeholder={readOnly ? '当前对话不可发送消息' : '描述你想完成的工作'}
      value={draft?.firstText ?? text}
      onValueChange={updateText}
      references={referenceOptions}
      onReferenceSelect={selectReference}
      readOnly={readOnly || creating || draft?.uncertain === true || Boolean(draft?.conversationId)}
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
      serviceTier={serviceTier}
      usage={usage}
      accessory={accessory}
      feedback={
        (error || modelError || (running && canSend)) && (
          <div className="flex flex-wrap items-center gap-2">
            {error && (
              <p role="alert" className="text-caption text-destructive">
                {draft?.uncertain ? `创建状态待确认 · ${error.message}` : error.message}
              </p>
            )}
            {modelError && (
              <Button size="xs" variant="ghost" onClick={retryModels}>
                重试加载模型
              </Button>
            )}
            {running && canSend && (
              <Button size="xs" variant="ghost" onClick={steer}>
                引导当前回合
              </Button>
            )}
          </div>
        )
      }
    />
  );
});
