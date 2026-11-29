import { useService } from '@batonai/bedrock/di/react';
import { SessionTranscript } from '@batonai/session-base/views';
import { observer } from 'mobx-react-lite';
import { IDelegationBaseService } from '../delegation-base/delegation-base.interface';
import { DelegationComposer } from './delegation-composer';
import { DelegationEntry } from './delegation-entry';
import { DelegationGrantNote } from './delegation-grant-note';
import { DelegationRunningBar } from './delegation-running-bar';

const slots = { interactionNote: DelegationGrantNote, delegation: DelegationEntry };
export const DelegationTaskView = observer(function DelegationTaskView({
  taskId,
  tabScope,
}: {
  readonly taskId: string;
  readonly tabScope: object;
}) {
  const service = useService(IDelegationBaseService),
    task = service.task(taskId),
    state = service.pending(taskId),
    sessionKey = `delegation:${taskId}`;
  if (!task) {
    return <p className="p-4 text-label text-muted-foreground">{state.error ?? '加载子任务…'}</p>;
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {state.error && (
        <p role="alert" className="px-5 py-2 text-caption text-destructive">
          {state.error}
        </p>
      )}
      <SessionTranscript sessionKey={sessionKey} tabScope={tabScope} slots={slots} />
      <div className="mx-auto w-full max-w-(--baton-conversation-width) px-5 pb-4">
        <DelegationRunningBar kind={task.owner.kind} id={task.owner.id} />
        <DelegationComposer sessionKey={sessionKey} />
      </div>
    </div>
  );
});
