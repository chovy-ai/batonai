import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { ConversationDelegationCard, type RunStatusValue } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useLayoutEffect } from 'react';
import { IDelegationBaseService } from '../delegation-base/delegation-base.interface';
import { DelegationApproval } from './delegation-approval';
import { DelegationQuestion } from './delegation-question';

const labels = new Map<string, string>([
  ['queued', '排队中'],
  ['running', '进行中'],
  ['waiting_approval', '等你确认'],
  ['waiting_answer', '等你回答'],
  ['waiting_parent', '等主会话回答'],
  ['completed', '已完成'],
  ['failed', '失败'],
  ['interrupted', '已中断'],
  ['cancelled', '已取消'],
]);
export const DelegationEntry = observer(function DelegationEntry({
  sessionKey,
  itemId,
  onOpenDelegation,
}: {
  readonly sessionKey: string;
  readonly itemId: string;
  readonly onOpenDelegation?: (taskId: string) => void;
}) {
  const service = useService(IDelegationBaseService),
    id = service.taskOf(sessionKey, itemId),
    task = id ? service.task(id) : undefined;
  useLayoutEffect(() => {
    if (!id) {
      return;
    }
    const hold = service.hold(id);
    return () => hold.dispose();
  }, [service, id]);
  const open = usePersistCallback(() => {
    if (id) {
      if (onOpenDelegation) {
        onOpenDelegation(id);
      } else {
        service.requestOpenTask(id);
      }
    }
  });
  const compact = service.isCompact(sessionKey, itemId),
    pending = id ? service.pending(id) : undefined;
  const status: RunStatusValue =
    task?.status === 'cancelled'
      ? 'interrupted'
      : task?.status.startsWith('waiting_')
        ? 'pending'
        : ((task?.status as RunStatusValue) ?? 'queued');
  return (
    <div className="grid min-w-0 gap-2">
      <ConversationDelegationCard
        title={task?.title ?? service.titleOf(sessionKey, itemId)}
        provider={task?.target.name ?? ''}
        targetLabel={task?.target.name}
        status={status}
        statusLabel={task ? labels.get(task.status) : '加载中…'}
        compact={compact}
        summary={task?.lastMessagePreview}
        onOpen={id ? open : undefined}
      />
      {!compact && task && task.grantUses > 0 && (
        <p className="px-3 text-caption text-muted-foreground">按授权放行 {task.grantUses} 次</p>
      )}
      {!compact &&
        id &&
        task?.interaction?.status === 'pending' &&
        (task.interaction.kind === 'approval' ? (
          <DelegationApproval taskId={id} />
        ) : (
          <DelegationQuestion key={task.interaction.interactionId} taskId={id} />
        ))}
      {pending?.error && (
        <p role="alert" className="px-3 text-caption text-destructive">
          {pending.error}
        </p>
      )}
    </div>
  );
});
