import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import { IDelegationBaseService } from '../delegation-base/delegation-base.interface';
export const DelegationRunningBar = observer(function DelegationRunningBar({
  kind,
  id,
}: {
  readonly kind: 'agentconversation' | 'agent';
  readonly id: string;
}) {
  const summary = useService(IDelegationBaseService).summary({ kind, id });
  return summary?.running ? (
    <p className="px-3 py-1 text-caption text-muted-foreground">
      后台子任务运行中（{summary.running} 个）
    </p>
  ) : null;
});
