import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import { IDelegationBaseService } from '../delegation-base/delegation-base.interface';
export const DelegationGrantNote = observer(function DelegationGrantNote({
  sessionKey,
  itemId,
}: {
  readonly sessionKey: string;
  readonly itemId: string;
}) {
  const use = useService(IDelegationBaseService).grantUse(
    sessionKey.slice('delegation:'.length),
    itemId,
  );
  return use ? <p className="text-caption text-muted-foreground">按授权放行</p> : null;
});
