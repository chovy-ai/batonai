import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import { IDelegationBaseService } from '../delegation-base/delegation-base.interface';
export const DelegationMark = observer(function DelegationMark({
  kind,
  id,
}: {
  readonly kind: 'agentconversation' | 'agent';
  readonly id: string;
}) {
  const summary = useService(IDelegationBaseService).summary({ kind, id });
  return summary?.waiting ? (
    <span className="text-caption text-warning-foreground">等你确认</span>
  ) : null;
});
