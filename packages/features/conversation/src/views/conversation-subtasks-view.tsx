import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { type SubtaskItemView, SubtasksPanel } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { conversationMessages } from './conversation-i18n';

export const ConversationSubtasksView = observer(function ConversationSubtasksView() {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);

  const labels = useMemo(
    () => ({
      emptyTitle: t('subtasksEmptyTitle'),
      emptyDescription: t('subtasksEmptyDescription'),
      approveOnce: t('approveOnce'),
      decline: t('decline'),
    }),
    [t],
  );

  const handleApprove = usePersistCallback((taskId: string, interactionId: string) => {
    void conversation.answerSubtaskApproval(taskId, interactionId, 'approved', 'once');
  });

  const handleDecline = usePersistCallback((taskId: string, interactionId: string) => {
    void conversation.answerSubtaskApproval(taskId, interactionId, 'declined', 'once');
  });

  const tasks: readonly SubtaskItemView[] = conversation.model.subtasks.map((task) => ({
    taskId: task.taskId,
    title: task.title,
    targetName: task.target.name,
    status: task.status,
    preview: task.lastMessagePreview,
    pendingInteractionId:
      task.interaction?.status === 'pending' ? task.interaction.interactionId : undefined,
    pendingKind: task.interaction?.kind,
  }));

  return (
    <SubtasksPanel
      tasks={tasks}
      labels={labels}
      onApproveTask={handleApprove}
      onDeclineTask={handleDecline}
    />
  );
});
