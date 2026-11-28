import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ConversationComposerProps } from '@batonai/ui/components';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

export function useConversationQueueEdit(id: string): ConversationComposerProps['editing'] {
  const service = useService(IAgentConversationService);
  const t = useTranslator(conversationMessages);
  const { queueEdit, savingQueueEdit } = service.composer(id);
  const position = queueEdit
    ? (service.conversation(id)?.queue.submissionIds.indexOf(queueEdit.submissionId) ?? -1) + 1
    : 0;
  const cancel = usePersistCallback(() => service.cancelQueuedEdit(id));
  return useMemo(
    () =>
      queueEdit
        ? {
            label: t('queueEditLabel', { position: position || '—' }),
            cancelLabel: t('queueEditCancel'),
            onCancel: cancel,
            disabled: savingQueueEdit,
          }
        : undefined,
    [queueEdit, position, t, savingQueueEdit],
  );
}
