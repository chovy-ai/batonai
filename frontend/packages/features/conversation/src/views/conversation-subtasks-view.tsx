import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { type QuestionItemView, type SubtaskItemView, SubtasksPanel } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IConversationService } from '../conversation/contract/conversation.interface';
import { conversationMessages } from './conversation-i18n';

export interface SubtaskThreadTarget {
  readonly taskId: string;
  readonly targetId: string;
  readonly ownerKind: 'agentconversation' | 'agent';
  readonly agentId?: string;
  readonly title: string;
}

export interface ConversationSubtasksViewProps {
  readonly onOpenSubtask?: (target: SubtaskThreadTarget) => void;
}

export const ConversationSubtasksView = observer(function ConversationSubtasksView({
  onOpenSubtask,
}: ConversationSubtasksViewProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);

  const labels = useMemo(
    () => ({
      emptyTitle: t('subtasksEmptyTitle'),
      emptyDescription: t('subtasksEmptyDescription'),
      approveOnce: t('approveOnce'),
      approveSession: t('approveSession'),
      approveParentSession: t('approveParentSession'),
      decline: t('decline'),
      grantUsesLabel: t('grantUsesLabel'),
      question: {
        title: t('questionTitle'),
        otherPlaceholder: t('questionOtherPlaceholder'),
        secretPlaceholder: t('questionSecretPlaceholder'),
        previous: t('questionPrev'),
        next: t('questionNext'),
        submit: t('questionSubmit'),
        cancel: t('questionCancel'),
      },
    }),
    [t],
  );

  const handleSelectTask = usePersistCallback((taskId: string) => {
    const found = conversation.model.subtasks.find((item) => item.taskId === taskId);
    if (!found || !onOpenSubtask) {
      return;
    }
    onOpenSubtask({
      taskId: found.taskId,
      targetId: found.owner.id,
      ownerKind: 'agentconversation',
      agentId: found.owner.agentId,
      title: found.title || found.target.name,
    });
  });

  const handleApprove = usePersistCallback(
    (
      taskId: string,
      interactionId: string,
      scope: 'once' | 'session' | 'root_session' = 'once',
    ) => {
      void conversation.answerSubtaskApproval(taskId, interactionId, 'approved', scope);
    },
  );

  const handleDecline = usePersistCallback((taskId: string, interactionId: string) => {
    void conversation.answerSubtaskApproval(taskId, interactionId, 'declined', 'once');
  });

  const handleAnswerQuestion = usePersistCallback(
    (taskId: string, interactionId: string, answers: Record<string, string[]>) => {
      void conversation.answerSubtaskQuestion(taskId, interactionId, {
        status: 'answered',
        answers,
      });
    },
  );

  const handleCancelQuestion = usePersistCallback((taskId: string, interactionId: string) => {
    void conversation.answerSubtaskQuestion(taskId, interactionId, { status: 'cancelled' });
  });

  const tasks: readonly SubtaskItemView[] = conversation.model.subtasks.map((task) => {
    const pending = task.interaction?.status === 'pending' ? task.interaction : undefined;
    let pendingQuestions: readonly QuestionItemView[] | undefined;
    if (pending?.kind === 'question' && 'questions' in pending.request) {
      pendingQuestions = pending.request.questions;
    }
    return {
      taskId: task.taskId,
      title: task.title,
      targetName: task.target.name,
      status: task.status,
      preview: task.lastMessagePreview,
      depth: task.depth,
      runningChildren: task.runningChildren,
      pendingInteractionId: pending?.interactionId,
      pendingKind: pending?.kind,
      pendingQuestions,
      grantUsesCount: task.grantUses,
    };
  });

  return (
    <SubtasksPanel
      tasks={tasks}
      labels={labels}
      onSelectTask={onOpenSubtask ? handleSelectTask : undefined}
      onApproveTask={handleApprove}
      onDeclineTask={handleDecline}
      onAnswerQuestion={handleAnswerQuestion}
      onCancelQuestion={handleCancelQuestion}
    />
  );
});
