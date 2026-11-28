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
    <div className="baton-conversation flex min-h-12 min-w-0 items-center gap-2 rounded-(--baton-radius-panel-compact) bg-attachment px-3.5 py-2 text-stream-label font-medium text-foreground ring-shadow-divider [&>button]:h-7 [&>button]:text-stream-action [&>button]:px-2.75">
      <span role="status" className="flex min-w-0 flex-1 items-center gap-2 [&_svg]:size-4">
        <RunStatusIcon status="running" decorative />
        <span className="-translate-y-px">
          {t('backgroundDelegationCount', { count: running })}
        </span>
      </span>
      <Button
        size="xs"
        variant="outline"
        disabled={stopping}
        aria-busy={stopping || undefined}
        onClick={stop}
      >
        <Square size={12} className="size-3 text-muted-foreground" aria-hidden="true" />
        <span className="stream-status-baseline text-subtle-foreground">{t('stopDelegation')}</span>
      </Button>
    </div>
  );
});
