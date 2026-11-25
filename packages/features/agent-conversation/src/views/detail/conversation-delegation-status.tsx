import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, RunStatusIcon, toast } from '@batonai/ui/components';
import { Square } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

interface ConversationDelegationStatusProps {
  readonly conversationId: string;
}

/** Shows running delegated tasks above the composer; stopping works while the conversation is idle. */
export const ConversationDelegationStatus = observer(function ConversationDelegationStatus({
  conversationId,
}: ConversationDelegationStatusProps) {
  const service = useService(IAgentConversationService);
  const running = service.list.summaries.get(conversationId)?.runningDelegations ?? 0;
  const [stopping, setStopping] = useState(false);
  const stop = usePersistCallback(async () => {
    setStopping(true);
    const error = await service.stopBackgroundTasks(conversationId);
    setStopping(false);
    if (error) {
      toast.error('无法停止子任务', { description: error.message });
    }
  });
  if (running <= 0) {
    return null;
  }
  return (
    <div className="flex min-w-0 items-center gap-2 px-1 py-1.5 text-caption text-muted-foreground">
      <span role="status" className="flex min-w-0 flex-1 items-center gap-1.5">
        <RunStatusIcon status="running" decorative />
        后台子任务运行中
      </span>
      <Button
        size="xs"
        variant="ghost"
        disabled={stopping}
        aria-busy={stopping || undefined}
        onClick={stop}
      >
        <Square size={12} aria-hidden="true" />
        停止子任务
      </Button>
    </div>
  );
});
