import { useService } from '@batonai/bedrock/di/react';
import { IDelegationBaseService } from '@batonai/delegation-base';
import { DelegationTaskView } from '@batonai/delegation-base/views';
import { usePersistCallback } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { ArrowLeft } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IUiConfigurationService, type PageSlotProps } from '../../ui-configuration.interface';
export const DelegationRoute = observer(function DelegationRoute({
  params,
  tabScope,
}: PageSlotProps) {
  const service = useService(IDelegationBaseService),
    ui = useService(IUiConfigurationService),
    id = params.taskId,
    task = id ? service.task(id) : undefined;
  const back = usePersistCallback(() => {
    const parent = task?.parent;
    if (!parent) {
      return;
    }
    ui.navigatePage(
      parent.kind === 'agent' ? 'agent-chat' : 'conversation',
      parent.kind === 'agent'
        ? { agentId: parent.agentId, sessionId: parent.id }
        : { conversationId: parent.id },
    );
  });
  if (!id) {
    return null;
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-11 shrink-0 items-center gap-2 px-3 ring-shadow-divider">
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="返回主会话"
          onClick={back}
          disabled={!task}
        >
          <ArrowLeft />
        </Button>
        <h1 className="truncate text-label font-medium">{task?.title ?? '子任务'}</h1>
      </header>
      <DelegationTaskView taskId={id} tabScope={tabScope} />
    </div>
  );
});
