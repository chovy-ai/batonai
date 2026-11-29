import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, ConversationApproval } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IDelegationBaseService } from '../delegation-base/delegation-base.interface';
export const DelegationApproval = observer(function DelegationApproval({
  taskId,
}: {
  readonly taskId: string;
}) {
  const service = useService(IDelegationBaseService),
    interaction = service.task(taskId)?.interaction,
    pending = service.pending(taskId);
  const answer = usePersistCallback(
    (status: 'approved' | 'declined', scope: 'once' | 'session' | 'parent_session') => {
      if (interaction) {
        service.answerApproval(taskId, interaction.interactionId, status, scope);
      }
    },
  );
  const once = usePersistCallback(() => answer('approved', 'once')),
    session = usePersistCallback(() => answer('approved', 'session')),
    parent = usePersistCallback(() => answer('approved', 'parent_session')),
    decline = usePersistCallback(() => answer('declined', 'once'));
  if (!interaction || !('command' in interaction.request)) {
    return null;
  }
  const request = interaction.request;
  return (
    <div className="grid gap-2">
      <ConversationApproval
        title={request.reason || request.tool}
        command={request.command}
        cwd={request.cwd}
        paths={request.paths}
        answering={pending.busy}
        onApprove={once}
        onDecline={decline}
      />
      <div className="flex flex-wrap gap-2">
        <Button size="xs" variant="outline" onClick={session} disabled={pending.busy}>
          这个子任务里同类都允许
        </Button>
        <Button size="xs" variant="outline" onClick={parent} disabled={pending.busy}>
          本会话所有子任务同类都允许
        </Button>
      </div>
    </div>
  );
});
