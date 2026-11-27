import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, RunStatusIcon, toast } from '@batonai/ui/components';
import { Square } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface ConversationDelegationStatusProps {
  readonly conversationId: string;
}

/** Shows running delegated tasks above the composer; stopping works while the conversation is idle. */
export const ConversationDelegationStatus = observer(function ConversationDelegationStatus({
  conversationId,
}: ConversationDelegationStatusProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const running = service.list.summaries.get(conversationId)?.runningDelegations ?? 0;
  const [stopping, setStopping] = useState(false);
  const stop = usePersistCallback(async () => {
    setStopping(true);
    const error = await service.stopBackgroundTasks(conversationId);
    setStopping(false);
    if (error) {
      toast.error(t('stopDelegationFailed'), { description: error.message });
    }
  });
  if (running <= 0) {
    return null;
  }
  return (
    <div className="baton-conversation flex min-h-10.5 min-w-0 items-center gap-2 rounded-lg bg-sidebar px-3 py-2 text-caption font-medium text-foreground ring-shadow-divider [&>button]:h-6 [&>button]:text-micro">
      <span role="status" className="flex min-w-0 flex-1 items-center gap-1.5">
        <RunStatusIcon status="running" decorative />
        {t('backgroundDelegationCount', { count: running })}
      </span>
      <Button
        size="xs"
        variant="outline"
        disabled={stopping}
        aria-busy={stopping || undefined}
        onClick={stop}
      >
        <Square size={12} className="size-3" aria-hidden="true" />
        <span className="text-muted-foreground">{t('stopDelegation')}</span>
      </Button>
    </div>
  );
});
